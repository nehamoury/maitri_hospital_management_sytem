package portal

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ErrNotFound is returned when a patient/id doesn't match any row.
var ErrNotFound = errors.New("record not found")

// ErrInvalidCredentials is returned when UHID + mobile don't match.
var ErrInvalidCredentials = errors.New("invalid uhid or mobile")

// Repository is the data-access layer for the patient portal.
type Repository interface {
	FindPatientByUhidMobile(uhid, mobile string) (*models.Patient, error)
	FindPatientByID(id uuid.UUID) (*models.Patient, error)
	FindAppointmentsByPatient(patientID uuid.UUID) ([]models.Appointment, error)
	FindPrescriptionsByPatient(patientID uuid.UUID) ([]models.Prescription, error)
	FindPrescriptionByIDForPatient(patientID, id uuid.UUID) (*models.Prescription, error)
	FindBillsByPatient(patientID uuid.UUID) ([]models.Bill, error)
	FindBillByIDForPatient(patientID, id uuid.UUID) (*models.Bill, error)
	FindAdmissionsByPatient(patientID uuid.UUID) ([]models.Admission, error)
	FindDietPlansByPatient(patientID uuid.UUID) ([]models.DietPlan, error)
	FindDietPlanMenus(planIDs []uuid.UUID) ([]models.DietPlanMenu, error)
	CreateAppointmentWithToken(appt *models.Appointment) error
	FindRolePermissionsByName(name string) ([]string, error)
	SetPortalPasswordHash(patientID uuid.UUID, hash string) error
	StoreRefreshToken(entry models.RefreshToken) error
	RevokeRefreshToken(hash, reason string) error
	RevokeRefreshTokensForUser(userID, reason string) error
}

type repository struct {
	db *gorm.DB
}

// NewRepository builds a portal Repository.
func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

func (r *repository) SetPortalPasswordHash(patientID uuid.UUID, hash string) error {
	return r.db.Model(&models.Patient{}).
		Where("id = ?", patientID).
		Update("portal_password_hash", hash).Error
}

func (r *repository) StoreRefreshToken(entry models.RefreshToken) error {
	return r.db.Create(&entry).Error
}

func (r *repository) RevokeRefreshToken(hash, reason string) error {
	now := time.Now()
	return r.db.Model(&models.RefreshToken{}).
		Where("token_hash = ? AND revoked_at IS NULL", hash).
		Updates(map[string]interface{}{"revoked_at": now, "revoked_reason": reason}).Error
}

func (r *repository) RevokeRefreshTokensForUser(userID, reason string) error {
	now := time.Now()
	return r.db.Model(&models.RefreshToken{}).
		Where("user_id = ? AND revoked_at IS NULL", userID).
		Updates(map[string]interface{}{"revoked_at": now, "revoked_reason": reason}).Error
}

func (r *repository) FindPatientByUhidMobile(uhid, mobile string) (*models.Patient, error) {
	var p models.Patient
	cleanUhid := strings.TrimSpace(uhid)
	cleanMobile := strings.TrimSpace(mobile)
	err := r.db.First(&p, "uh_id = ? AND mobile = ? AND is_active = ?", cleanUhid, cleanMobile, true).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrInvalidCredentials
	}
	return &p, err
}

func (r *repository) FindPatientByID(id uuid.UUID) (*models.Patient, error) {
	var p models.Patient
	err := r.db.First(&p, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &p, err
}

func (r *repository) FindAppointmentsByPatient(patientID uuid.UUID) ([]models.Appointment, error) {
	var list []models.Appointment
	err := r.db.Preload("Patient").Preload("Doctor.User").
		Where("patient_id = ?", patientID).
		Order("appointment_date desc, token_number asc").
		Find(&list).Error
	return list, err
}

func (r *repository) FindPrescriptionsByPatient(patientID uuid.UUID) ([]models.Prescription, error) {
	var list []models.Prescription
	err := r.db.Joins("JOIN encounters ON encounters.id = prescriptions.encounter_id").
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Items").
		Where("encounters.patient_id = ?", patientID).
		Order("prescriptions.created_at desc").
		Find(&list).Error
	return list, err
}

func (r *repository) FindPrescriptionByIDForPatient(patientID, id uuid.UUID) (*models.Prescription, error) {
	var p models.Prescription
	err := r.db.Joins("JOIN encounters ON encounters.id = prescriptions.encounter_id").
		Preload("Encounter.Patient").
		Preload("Encounter.Department").
		Preload("Encounter.Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Encounter.Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Items").
		Where("prescriptions.id = ? AND encounters.patient_id = ?", id, patientID).
		First(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &p, err
}

func (r *repository) FindBillsByPatient(patientID uuid.UUID) ([]models.Bill, error) {
	var list []models.Bill
	err := r.db.Preload("Items").Preload("Payments").Preload("BilledBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Where("patient_id = ?", patientID).
		Order("created_at desc").
		Find(&list).Error
	return list, err
}

func (r *repository) FindBillByIDForPatient(patientID, id uuid.UUID) (*models.Bill, error) {
	var b models.Bill
	err := r.db.Preload("Patient").Preload("Items").Preload("BilledBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).Preload("Payments").
		Where("id = ? AND patient_id = ?", id, patientID).
		First(&b).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &b, err
}

// FindAdmissionsByPatient returns the patient's IPD stays with their current
// bed/ward so the portal can label the diet chart.
func (r *repository) FindAdmissionsByPatient(patientID uuid.UUID) ([]models.Admission, error) {
	var list []models.Admission
	err := r.db.Preload("Bed.Ward").
		Where("patient_id = ?", patientID).
		Order("admission_date desc").
		Find(&list).Error
	return list, err
}

// FindDietPlansByPatient returns all diet plans prescribed during the
// patient's admissions, active ones first.
func (r *repository) FindDietPlansByPatient(patientID uuid.UUID) ([]models.DietPlan, error) {
	var list []models.DietPlan
	err := r.db.Preload("OrderedByUser").
		Where("patient_id = ?", patientID).
		Order("is_active desc, start_date desc, created_at desc").
		Find(&list).Error
	return list, err
}

// FindDietPlanMenus returns the saved day-wise menu rows for the given plans.
func (r *repository) FindDietPlanMenus(planIDs []uuid.UUID) ([]models.DietPlanMenu, error) {
	if len(planIDs) == 0 {
		return nil, nil
	}
	var list []models.DietPlanMenu
	err := r.db.
		Where("diet_plan_id IN ?", planIDs).
		Order("day_no asc, group_sort asc, sort_order asc").
		Find(&list).Error
	return list, err
}

// CreateAppointmentWithToken mirrors the appointments module: assigns the
// next token for (DoctorID, AppointmentDate) inside a transaction that
// locks the doctor row so concurrent bookings never collide.
func (r *repository) CreateAppointmentWithToken(appt *models.Appointment) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var doctor models.Doctor
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&doctor, "id = ?", appt.DoctorID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("doctor not found")
			}
			return err
		}

		dayStart := time.Date(
			appt.AppointmentDate.Year(), appt.AppointmentDate.Month(), appt.AppointmentDate.Day(),
			0, 0, 0, 0, appt.AppointmentDate.Location(),
		)
		dayEnd := dayStart.Add(24 * time.Hour)

		var maxToken int
		row := tx.Model(&models.Appointment{}).
			Select("COALESCE(MAX(token_number), 0)").
			Where("doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status != ?",
				appt.DoctorID, dayStart, dayEnd, models.AppointmentCancelled).
			Row()
		if err := row.Scan(&maxToken); err != nil {
			return err
		}

		appt.TokenNumber = maxToken + 1
		appt.Status = models.AppointmentScheduled
		appt.AppointmentDate = dayStart

		var systemUser models.User
		if err := tx.Where("email = ?", "admin@ahms.local").First(&systemUser).Error; err != nil {
			return fmt.Errorf("system user for booking not found: %w", err)
		}
		appt.BookedByUserID = systemUser.ID

		return tx.Create(appt).Error
	})
}

func (r *repository) FindRolePermissionsByName(name string) ([]string, error) {
	var role models.Role
	if err := r.db.Preload("Permissions").Where("name = ?", name).First(&role).Error; err != nil {
		return nil, err
	}
	permissions := make([]string, 0, len(role.Permissions))
	for _, p := range role.Permissions {
		permissions = append(permissions, p.Name)
	}
	return permissions, nil
}
