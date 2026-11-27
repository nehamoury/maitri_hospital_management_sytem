package encounters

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

// ErrNotFound is returned when an encounter id doesn't match any row.
var ErrNotFound = errors.New("encounter not found")

// ErrTokenLimitReached is returned when a doctor already has 30 encounters
// registered on the requested day. The hospital's daily token cap is 30.
var ErrTokenLimitReached = errors.New("daily token limit reached (30) for this doctor")

// ErrDepartmentDoctorMismatch is returned when an encounter is booked with a
// doctor who does not belong to the selected department.
var ErrDepartmentDoctorMismatch = errors.New("selected doctor does not belong to the selected department")

// Repository is the data-access layer for encounters. CreateWithToken
// assigns the next sequential token for (DoctorID, VisitDate) inside a
// transaction that row-locks the doctor row, so concurrent registrations
// for the same doctor on the same day can never collide.
type Repository interface {
	CreateWithToken(e *models.Encounter) error
	// PatientAccessible applies the central doctor/patient access policy.
	PatientAccessible(patientID, doctorID uuid.UUID) (bool, error)
	FindAll(patientID, departmentID, doctorID *uuid.UUID, status string, date *time.Time, encounterType string, scope *models.DataScope) ([]models.Encounter, error)
	FindByID(id uuid.UUID, scope *models.DataScope) (*models.Encounter, error)
	FindByAdmissionID(admissionID uuid.UUID, scope *models.DataScope) ([]models.Encounter, error)
	UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Encounter, error)
	SetReferral(id uuid.UUID, referralID uuid.UUID) error
}

type repository struct {
	db *gorm.DB
}

// NewRepository builds a Repository backed by GORM/PostgreSQL.
func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

func (r *repository) CreateWithToken(e *models.Encounter) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		// Validate and lock the doctor row — serializes concurrent token
		// assignment for the same doctor/date.
		var doctor models.Doctor
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&doctor, "id = ?", e.DoctorID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("doctor not found")
			}
			return err
		}

		var patient models.Patient
		if err := tx.First(&patient, "id = ?", e.PatientID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("patient not found")
			}
			return err
		}

		if doctor.DepartmentID != e.DepartmentID {
			return ErrDepartmentDoctorMismatch
		}
		var dept models.Department
		if err := tx.First(&dept, "id = ?", e.DepartmentID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("department not found")
			}
			return err
		}

		dayStart := time.Date(e.VisitDate.Year(), e.VisitDate.Month(), e.VisitDate.Day(),
			0, 0, 0, 0, e.VisitDate.Location())
		dayEnd := dayStart.Add(24 * time.Hour)

		var existingApptToken int
		existingApptRow := tx.Raw(
			"SELECT COALESCE(token_number, 0) FROM appointments WHERE patient_id = ? AND doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status != ? AND deleted_at IS NULL ORDER BY token_number ASC LIMIT 1",
			e.PatientID, e.DoctorID, dayStart, dayEnd, models.AppointmentCancelled,
		).Row()
		if err := existingApptRow.Scan(&existingApptToken); err == nil && existingApptToken > 0 {
			e.TokenNumber = existingApptToken
			e.VisitDate = dayStart
			return tx.Create(e).Error
		}

		var maxToken int
		row := tx.Model(&models.Encounter{}).
			Select("COALESCE(MAX(token_number), 0)").
			Where("doctor_id = ? AND visit_date >= ? AND visit_date < ?",
				e.DoctorID, dayStart, dayEnd).
			Row()
		if err := row.Scan(&maxToken); err != nil {
			return err
		}

		// Single source of truth: appointments and encounters share one
		// token counter per doctor per day, so the two modules can never
		// hand out duplicate token numbers.
		var apptMax int
		apptRow := tx.Raw(
			"SELECT COALESCE(MAX(token_number), 0) FROM appointments WHERE doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status != ? AND deleted_at IS NULL",
			e.DoctorID, dayStart, dayEnd, models.AppointmentCancelled).Row()
		if err := apptRow.Scan(&apptMax); err != nil {
			return err
		}
		if apptMax > maxToken {
			maxToken = apptMax
		}

		// Hospital daily token cap: 30 per doctor per day.
		if maxToken >= 30 {
			return ErrTokenLimitReached
		}

		e.TokenNumber = maxToken + 1
		e.VisitDate = dayStart

		return tx.Create(e).Error
	})
}

// PatientAccessible reports whether the doctor has a direct care
// relationship with the patient (appointment, encounter or referral).
func (r *repository) PatientAccessible(patientID, doctorID uuid.UUID) (bool, error) {
	clause, args := access.PatientAccessClause("patients.id", doctorID)
	var count int64
	err := r.db.Model(&models.Patient{}).
		Where("patients.id = ?", patientID).
		Where(clause, args...).
		Count(&count).Error
	return count > 0, err
}

func (r *repository) FindAll(patientID, departmentID, doctorID *uuid.UUID, status string, date *time.Time, encounterType string, scope *models.DataScope) ([]models.Encounter, error) {
	query := r.db.Preload("Patient", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).Preload("Department").Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Order("visit_date desc, token_number asc")

	if patientID != nil {
		query = query.Where("patient_id = ?", *patientID)
	}
	if departmentID != nil {
		query = query.Where("department_id = ?", *departmentID)
	}
	if doctorID != nil {
		query = query.Where("doctor_id = ?", *doctorID)
	}
	if status != "" {
		query = query.Where("status = ?", status)
	}
	if encounterType != "" {
		query = query.Where("encounter_type = ?", encounterType)
	}
	if date != nil {
		dayStart := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, date.Location())
		dayEnd := dayStart.Add(24 * time.Hour)
		query = query.Where("visit_date >= ? AND visit_date < ?", dayStart, dayEnd)
	}

	if scope != nil && scope.DoctorID != nil {
		query = query.Where("doctor_id = ?", *scope.DoctorID)
	}

	var list []models.Encounter
	err := query.Find(&list).Error
	return list, err
}

// FindByAdmissionID returns the encounters created for an IPD admission
// (usually exactly one). The IPD encounter carries the admission's clinical
// record link, so printouts can resolve the admission's case history.
func (r *repository) FindByAdmissionID(admissionID uuid.UUID, scope *models.DataScope) ([]models.Encounter, error) {
	query := r.db.
		Preload("Patient", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Department").
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Consultations.Diagnoses").
		Where("admission_id = ?", admissionID).
		Order("created_at asc")
	if scope != nil && scope.DoctorID != nil {
		query = query.Where("doctor_id = ?", *scope.DoctorID)
	}
	var list []models.Encounter
	err := query.Find(&list).Error
	return list, err
}

func (r *repository) FindByID(id uuid.UUID, scope *models.DataScope) (*models.Encounter, error) {
	var e models.Encounter
	err := r.db.
		Preload("Patient", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Department").
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Consultations.Diagnoses").
		Preload("Diagnoses").
		Preload("Prescriptions.Items").
		First(&e, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}

	if scope != nil && scope.DoctorID != nil {
		if e.DoctorID != *scope.DoctorID {
			return nil, ErrNotFound // Or a forbidden error, but NotFound is safer against probing
		}
	}

	return &e, err
}

func (r *repository) UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Encounter, error) {
	query := r.db.Model(&models.Encounter{}).Where("id = ?", id)
	if scope != nil && scope.DoctorID != nil {
		// Doctors may only advance the status of their own encounters.
		query = query.Where("doctor_id = ?", *scope.DoctorID)
	}
	result := query.Update("status", status)
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrNotFound
	}
	enc, err := r.FindByID(id, scope)
	if err != nil {
		return nil, err
	}
	if status == models.EncounterCompleted {
		dayStart := time.Date(enc.VisitDate.Year(), enc.VisitDate.Month(), enc.VisitDate.Day(),
			0, 0, 0, 0, enc.VisitDate.Location())
		dayEnd := dayStart.Add(24 * time.Hour)
		_ = r.db.Model(&models.Appointment{}).
			Where("patient_id = ? AND doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status = ?",
				enc.PatientID, enc.DoctorID, dayStart, dayEnd, models.AppointmentScheduled).
			Update("status", models.AppointmentCompleted).Error
	}
	return enc, nil
}

func (r *repository) SetReferral(id uuid.UUID, referralID uuid.UUID) error {
	return r.db.Model(&models.Encounter{}).Where("id = ?", id).Update("referral_id", referralID).Error
}
