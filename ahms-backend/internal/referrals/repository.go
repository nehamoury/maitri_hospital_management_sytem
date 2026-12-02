package referrals

import (
	"errors"
	"fmt"
	"time"

	"github.com/ahms/backend/internal/access"
	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ErrNotFound is returned when a referral/encounter id doesn't match.
var ErrNotFound = errors.New("referral not found")

// ErrInvalidSourceEncounter is returned when the supplied source encounter
// belongs to a different patient than the referral.
var ErrInvalidSourceEncounter = errors.New("source encounter does not belong to the referred patient")

// ErrPreferredDoctorDepartment is returned when the preferred receiving
// doctor is not a doctor of the destination department.
var ErrPreferredDoctorDepartment = errors.New("preferred doctor does not belong to the destination department")

// Repository is the data-access layer for referrals. CreateWithNumber
// issues the next REF-YYYY-NNNNNN number under a row lock on the year's
// counter, inside the same transaction that creates the referral.
type Repository interface {
	CreateWithNumber(r *models.Referral) error
	FindIncoming(toDepartmentID uuid.UUID, statuses []string, scope *models.DataScope) ([]models.Referral, error)
	FindByID(id uuid.UUID, scope *models.DataScope) (*models.Referral, error)
	UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Referral, error)
	FindEncounterWithHistory(id uuid.UUID) (*models.Encounter, error)
	FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error)
	FindDoctorUserID(doctorID uuid.UUID) (uuid.UUID, error)
	FindActiveDoctorUserIDsByDepartment(deptID uuid.UUID) ([]uuid.UUID, error)
	AttachFile(att *models.ReferralAttachment) error
	FindAttachmentsByReferralID(referralID uuid.UUID, scope *models.DataScope) ([]models.ReferralAttachment, error)
	FindAttachmentByID(id uuid.UUID, scope *models.DataScope) (*models.ReferralAttachment, error)
	DeleteAttachment(id uuid.UUID, scope *models.DataScope) error
}

type repository struct {
	db *gorm.DB
}

// NewRepository builds a Repository backed by GORM/PostgreSQL.
func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

// applyDoctorScope restricts referral queries to referrals the given
// doctor is entitled to see: patients the doctor has treated, or referrals
// whose PreferredDoctorID is that doctor in an authorized workflow state.
//
// Department membership alone NEVER grants access: a referral addressed to
// Doctor B must not be visible to every doctor in Doctor B's department.
// A nil scope or a scope without a DoctorID leaves the query unscoped
// (admin/receptionist keep their hospital-wide workflow).
func applyDoctorScope(q *gorm.DB, scope *models.DataScope) *gorm.DB {
	if scope == nil || scope.DoctorID == nil {
		return q
	}
	statuses := make([]interface{}, 0, len(access.ReferralAccessStatuses))
	for _, s := range access.ReferralAccessStatuses {
		statuses = append(statuses, s)
	}
	deptStatuses := make([]interface{}, 0, len(access.DepartmentReferralActiveStatuses))
	for _, s := range access.DepartmentReferralActiveStatuses {
		deptStatuses = append(deptStatuses, s)
	}
	args := []interface{}{*scope.DoctorID, *scope.DoctorID}
	args = append(args, statuses...)
	args = append(args, *scope.DoctorID)
	args = append(args, deptStatuses...)
	return q.Where(`(
		EXISTS (SELECT 1 FROM encounters WHERE encounters.patient_id = referrals.patient_id AND encounters.doctor_id = ? AND encounters.deleted_at IS NULL)
		OR (
			referrals.preferred_doctor_id = ? AND referrals.deleted_at IS NULL
			AND referrals.status IN (`+placeholders(len(statuses))+`)
		)
		OR (
			referrals.preferred_doctor_id IS NULL AND referrals.deleted_at IS NULL
			AND EXISTS (SELECT 1 FROM doctors doc WHERE doc.id = ? AND doc.department_id = referrals.to_department_id AND doc.is_active = true AND doc.deleted_at IS NULL)
			AND referrals.status IN (`+placeholders(len(deptStatuses))+`)
		)
	)`, args...)
}

func placeholders(n int) string {
	if n <= 0 {
		return ""
	}
	s := "?"
	for i := 1; i < n; i++ {
		s += ", ?"
	}
	return s
}

func (r *repository) CreateWithNumber(referral *models.Referral) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		// Validate and lock the source encounter.
		var enc models.Encounter
		if err := tx.First(&enc, "id = ?", referral.SourceEncounterID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("source encounter not found")
			}
			return err
		}
		if enc.PatientID != referral.PatientID {
			return ErrInvalidSourceEncounter
		}
		var patient models.Patient
		if err := tx.First(&patient, "id = ?", referral.PatientID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("patient not found")
			}
			return err
		}
		var toDept models.Department
		if err := tx.First(&toDept, "id = ?", referral.ToDepartmentID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("destination department not found")
			}
			return err
		}
		if referral.PreferredDoctorID != nil {
			var preferred models.Doctor
			if err := tx.First(&preferred, "id = ?", *referral.PreferredDoctorID).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return fmt.Errorf("preferred doctor not found")
				}
				return err
			}
			if preferred.DepartmentID != referral.ToDepartmentID {
				return ErrPreferredDoctorDepartment
			}
		}

		year := time.Now().Year()
		var counter models.ReferralCounter
		err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("year = ?", year).
			First(&counter).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			counter = models.ReferralCounter{Year: year, LastNumber: 0}
			if err := tx.Create(&counter).Error; err != nil {
				return fmt.Errorf("failed to initialize referral counter: %w", err)
			}
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
				Where("year = ?", year).First(&counter).Error; err != nil {
				return err
			}
		} else if err != nil {
			return fmt.Errorf("failed to lock referral counter: %w", err)
		}

		next := counter.LastNumber + 1
		referral.ReferralNo = fmt.Sprintf("REF-%d-%06d", year, next)
		referral.Status = models.ReferralCreated

		if err := tx.Create(referral).Error; err != nil {
			return err
		}
		return tx.Model(&models.ReferralCounter{}).
			Where("year = ?", year).
			Update("last_number", next).Error
	})
}

func (r *repository) FindIncoming(toDepartmentID uuid.UUID, statuses []string, scope *models.DataScope) ([]models.Referral, error) {
	query := r.db.Preload("Patient").Preload("FromDepartment").Preload("ToDepartment").
		Where("to_department_id = ?", toDepartmentID)
	applyDoctorScope(query, scope)
	if len(statuses) > 0 {
		query = query.Where("status IN ?", statuses)
	}
	var list []models.Referral
	err := query.Order("created_at desc").Find(&list).Error
	return list, err
}

func (r *repository) FindByID(id uuid.UUID, scope *models.DataScope) (*models.Referral, error) {
	var referral models.Referral
	query := r.db.Preload("Patient").
		Preload("FromDepartment").
		Preload("ToDepartment").
		Preload("PreferredDoctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("PreferredDoctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("ReferredBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Attachments.UploadedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("SourceEncounter.Department").
		Preload("SourceEncounter.Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("SourceEncounter.Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("SourceEncounter.Consultations.Diagnoses").
		Preload("SourceEncounter.Diagnoses").
		Preload("SourceEncounter.Prescriptions.Items").
		Where("referrals.id = ?", id)
	applyDoctorScope(query, scope)
	err := query.First(&referral).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &referral, err
}

func (r *repository) UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Referral, error) {
	query := r.db.Model(&models.Referral{}).Where("referrals.id = ?", id)
	applyDoctorScope(query, scope)
	result := query.Update("status", status)
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrNotFound
	}
	return r.FindByID(id, scope)
}

func (r *repository) FindEncounterWithHistory(id uuid.UUID) (*models.Encounter, error) {
	var enc models.Encounter
	err := r.db.Preload("Department").
		Preload("Doctor.User").
		Preload("Consultations.Doctor.User").
		Preload("Consultations.Diagnoses").
		Preload("Diagnoses").
		Preload("Prescriptions.Items").
		First(&enc, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &enc, err
}

func (r *repository) FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error) {
	var doctor models.Doctor
	err := r.db.Preload("User").First(&doctor, "user_id = ?", userID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &doctor, err
}

func (r *repository) FindDoctorUserID(doctorID uuid.UUID) (uuid.UUID, error) {
	var userID uuid.UUID
	err := r.db.Table("doctors").
		Joins("JOIN users ON users.id = doctors.user_id AND users.deleted_at IS NULL AND users.is_active = true").
		Where("doctors.id = ? AND doctors.is_active = true AND doctors.deleted_at IS NULL", doctorID).
		Select("doctors.user_id").
		Take(&userID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return uuid.Nil, ErrNotFound
	}
	return userID, err
}

func (r *repository) FindActiveDoctorUserIDsByDepartment(deptID uuid.UUID) ([]uuid.UUID, error) {
	var userIDs []uuid.UUID
	err := r.db.Table("doctors").
		Joins("JOIN users ON users.id = doctors.user_id AND users.deleted_at IS NULL AND users.is_active = true").
		Where("doctors.department_id = ? AND doctors.is_active = true AND doctors.deleted_at IS NULL", deptID).
		Pluck("doctors.user_id", &userIDs).Error
	return userIDs, err
}

func (r *repository) AttachFile(att *models.ReferralAttachment) error {
	return r.db.Create(att).Error
}

// applyAttachmentDoctorScope restricts attachment queries to referrals
// the given doctor is entitled to see — patients the doctor treated, or
// referrals addressed to that doctor (never to their whole department).
func applyAttachmentDoctorScope(q *gorm.DB, scope *models.DataScope, table string) *gorm.DB {
	if scope == nil || scope.DoctorID == nil {
		return q
	}
	statuses := make([]interface{}, 0, len(access.ReferralAccessStatuses))
	for _, s := range access.ReferralAccessStatuses {
		statuses = append(statuses, s)
	}
	deptStatuses := make([]interface{}, 0, len(access.DepartmentReferralActiveStatuses))
	for _, s := range access.DepartmentReferralActiveStatuses {
		deptStatuses = append(deptStatuses, s)
	}
	args := []interface{}{*scope.DoctorID, *scope.DoctorID}
	args = append(args, statuses...)
	args = append(args, *scope.DoctorID)
	args = append(args, deptStatuses...)
	return q.Where(`EXISTS (SELECT 1 FROM referrals WHERE referrals.id = `+table+`.referral_id AND (
		EXISTS (SELECT 1 FROM encounters WHERE encounters.patient_id = referrals.patient_id AND encounters.doctor_id = ? AND encounters.deleted_at IS NULL)
		OR (
			referrals.preferred_doctor_id = ? AND referrals.deleted_at IS NULL
			AND referrals.status IN (`+placeholders(len(statuses))+`)
		)
		OR (
			referrals.preferred_doctor_id IS NULL AND referrals.deleted_at IS NULL
			AND EXISTS (SELECT 1 FROM doctors doc WHERE doc.id = ? AND doc.department_id = referrals.to_department_id AND doc.is_active = true AND doc.deleted_at IS NULL)
			AND referrals.status IN (`+placeholders(len(deptStatuses))+`)
		)
	))`, args...)
}

func (r *repository) FindAttachmentsByReferralID(referralID uuid.UUID, scope *models.DataScope) ([]models.ReferralAttachment, error) {
	var list []models.ReferralAttachment
	query := r.db.Preload("UploadedBy").
		Where("referral_attachments.referral_id = ?", referralID)
	applyAttachmentDoctorScope(query, scope, "referral_attachments")
	err := query.
		Order("referral_attachments.created_at desc").
		Find(&list).Error
	return list, err
}

func (r *repository) FindAttachmentByID(id uuid.UUID, scope *models.DataScope) (*models.ReferralAttachment, error) {
	var att models.ReferralAttachment
	query := r.db.Where("referral_attachments.id = ?", id)
	applyAttachmentDoctorScope(query, scope, "referral_attachments")
	err := query.First(&att).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &att, err
}

func (r *repository) DeleteAttachment(id uuid.UUID, scope *models.DataScope) error {
	query := r.db.Where("referral_attachments.id = ?", id)
	applyAttachmentDoctorScope(query, scope, "referral_attachments")
	result := query.Delete(&models.ReferralAttachment{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}
