package consultations

import (
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// ErrNotFound is returned when a consultation/encounter id doesn't match.
var ErrNotFound = errors.New("consultation not found")

// Repository is the data-access layer for consultations.
type Repository interface {
	FindByEncounterID(encounterID uuid.UUID, scope *models.DataScope) (*models.Consultation, error)
	FindByID(id uuid.UUID, scope *models.DataScope) (*models.Consultation, error)
	CreateWithDiagnoses(c *models.Consultation, diagnoses []models.Diagnosis) error
	UpdateWithDiagnoses(c *models.Consultation, diagnoses []models.Diagnosis) error
	FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error)
	FindEncounterByID(id uuid.UUID, scope *models.DataScope) (*models.Encounter, error)
	CompleteEncounter(encounterID uuid.UUID, scope *models.DataScope) error
}

type repository struct {
	db *gorm.DB
}

// NewRepository builds a Repository backed by GORM/PostgreSQL.
func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

// doctorScope restricts a consultation to one a (doctor) user actually owns.
// The consultation's DoctorID mirrors Encounter.DoctorID at save time, so a
// doctor can only ever resolve/act on consultations they authored.
func doctorScope(query *gorm.DB, scope *models.DataScope) *gorm.DB {
	if scope != nil && scope.DoctorID != nil {
		return query.Where("consultations.doctor_id = ?", *scope.DoctorID)
	}
	return query
}

func (r *repository) FindByEncounterID(encounterID uuid.UUID, scope *models.DataScope) (*models.Consultation, error) {
	var c models.Consultation
	query := r.db.Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).Preload("Diagnoses").
		Where("encounter_id = ?", encounterID)
	query = doctorScope(query, scope)
	err := query.First(&c).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &c, err
}

func (r *repository) FindByID(id uuid.UUID, scope *models.DataScope) (*models.Consultation, error) {
	var c models.Consultation
	query := r.db.Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).Preload("Diagnoses").
		Where("id = ?", id)
	query = doctorScope(query, scope)
	err := query.First(&c).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &c, err
}

func (r *repository) CreateWithDiagnoses(c *models.Consultation, diagnoses []models.Diagnosis) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(c).Error; err != nil {
			return err
		}
		for i := range diagnoses {
			diagnoses[i].ConsultationID = &c.ID
			if err := tx.Create(&diagnoses[i]).Error; err != nil {
				return err
			}
		}
		if err := syncPatientMedicalVitals(tx, c.EncounterID, c.Vitals); err != nil {
			return err
		}
		return nil
	})
}

func (r *repository) UpdateWithDiagnoses(c *models.Consultation, diagnoses []models.Diagnosis) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Save(c).Error; err != nil {
			return err
		}
		// Replace diagnoses for this consultation.
		if err := tx.Where("consultation_id = ?", c.ID).Delete(&models.Diagnosis{}).Error; err != nil {
			return err
		}
		for i := range diagnoses {
			diagnoses[i].ID = uuid.Nil
			diagnoses[i].ConsultationID = &c.ID
			if err := tx.Create(&diagnoses[i]).Error; err != nil {
				return err
			}
		}
		if err := syncPatientMedicalVitals(tx, c.EncounterID, c.Vitals); err != nil {
			return err
		}
		return nil
	})
}

func (r *repository) FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error) {
	var doctor models.Doctor
	err := r.db.Preload("User").First(&doctor, "user_id = ?", userID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &doctor, err
}

func (r *repository) FindEncounterByID(id uuid.UUID, scope *models.DataScope) (*models.Encounter, error) {
	var enc models.Encounter
	query := r.db.Where("id = ?", id)
	if scope != nil && scope.DoctorID != nil {
		// A doctor may only consult on encounters they are the treating doctor for.
		query = query.Where("doctor_id = ?", *scope.DoctorID)
	}
	err := query.First(&enc).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &enc, err
}

func (r *repository) CompleteEncounter(encounterID uuid.UUID, scope *models.DataScope) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var enc models.Encounter
		findQuery := tx.Select("id", "patient_id", "doctor_id", "visit_date").Where("id = ?", encounterID)
		if scope != nil && scope.DoctorID != nil {
			findQuery = findQuery.Where("doctor_id = ?", *scope.DoctorID)
		}
		if err := findQuery.First(&enc).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}

		if err := tx.Model(&models.Encounter{}).
			Where("id = ?", enc.ID).
			Update("status", models.EncounterCompleted).Error; err != nil {
			return err
		}

		// Sync any matching scheduled appointment on the same visit date so it
		// appears as COMPLETED rather than Past / Missed.
		dayStart := time.Date(enc.VisitDate.Year(), enc.VisitDate.Month(), enc.VisitDate.Day(),
			0, 0, 0, 0, enc.VisitDate.Location())
		dayEnd := dayStart.Add(24 * time.Hour)
		return tx.Model(&models.Appointment{}).
			Where("patient_id = ? AND doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status = ?",
				enc.PatientID, enc.DoctorID, dayStart, dayEnd, models.AppointmentScheduled).
			Update("status", models.AppointmentCompleted).Error
	})
}

// syncPatientMedicalVitals automatically updates the patient's master record with
// blood group, height, weight, calculated BMI, blood pressure, pulse, and sugar
// recorded during consultation by the consulting doctor.
func syncPatientMedicalVitals(tx *gorm.DB, encounterID uuid.UUID, vitals models.JSONB) error {
	if len(vitals) == 0 {
		return nil
	}
	var enc models.Encounter
	if err := tx.Select("id", "patient_id").First(&enc, "id = ?", encounterID).Error; err != nil {
		return nil // skip silently if encounter not found
	}
	if enc.PatientID == uuid.Nil {
		return nil
	}

	updates := map[string]interface{}{}

	// Height in cm
	if val, ok := vitals["height"]; ok {
		if s, ok := val.(string); ok && s != "" {
			if f, err := strconv.ParseFloat(s, 64); err == nil && f > 0 {
				updates["height_cm"] = f
			}
		} else if f, ok := val.(float64); ok && f > 0 {
			updates["height_cm"] = f
		}
	}

	// Weight in kg
	if val, ok := vitals["weight"]; ok {
		if s, ok := val.(string); ok && s != "" {
			if f, err := strconv.ParseFloat(s, 64); err == nil && f > 0 {
				updates["weight_kg"] = f
			}
		} else if f, ok := val.(float64); ok && f > 0 {
			updates["weight_kg"] = f
		}
	}

	// BMI (calculated or provided)
	if val, ok := vitals["bmi"]; ok {
		if s, ok := val.(string); ok && s != "" {
			if f, err := strconv.ParseFloat(s, 64); err == nil && f > 0 {
				updates["bmi"] = f
			}
		} else if f, ok := val.(float64); ok && f > 0 {
			updates["bmi"] = f
		}
	}
	if _, hasBMI := updates["bmi"]; !hasBMI {
		h, hOk := updates["height_cm"].(float64)
		w, wOk := updates["weight_kg"].(float64)
		if hOk && wOk && h > 0 {
			updates["bmi"] = math.Round((w/((h/100)*(h/100)))*10) / 10
		}
	}

	// Blood Group
	if val, ok := vitals["blood_group"]; ok {
		if s, ok := val.(string); ok {
			bg := strings.TrimSpace(s)
			if bg != "" {
				updates["blood_group"] = bg
			}
		}
	}

	// Blood Pressure (systolic/diastolic or combined string)
	var bpSys, bpDia string
	if sVal, ok := vitals["bp_systolic"]; ok {
		if s, ok := sVal.(string); ok {
			bpSys = strings.TrimSpace(s)
		}
	}
	if dVal, ok := vitals["bp_diastolic"]; ok {
		if s, ok := dVal.(string); ok {
			bpDia = strings.TrimSpace(s)
		}
	}
	if bpSys != "" && bpDia != "" {
		updates["blood_pressure"] = fmt.Sprintf("%s/%s", bpSys, bpDia)
	} else if bpVal, ok := vitals["blood_pressure"]; ok {
		if s, ok := bpVal.(string); ok && strings.TrimSpace(s) != "" {
			updates["blood_pressure"] = strings.TrimSpace(s)
		}
	}

	// Pulse
	if val, ok := vitals["pulse"]; ok {
		if s, ok := val.(string); ok && strings.TrimSpace(s) != "" {
			updates["pulse"] = strings.TrimSpace(s)
		}
	}

	// Sugar
	if val, ok := vitals["blood_sugar"]; ok {
		if s, ok := val.(string); ok && strings.TrimSpace(s) != "" {
			updates["sugar"] = strings.TrimSpace(s)
		}
	}

	if len(updates) > 0 {
		return tx.Model(&models.Patient{}).Where("id = ?", enc.PatientID).Updates(updates).Error
	}
	return nil
}
