package records

import (
	"errors"
	"fmt"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// BirthFilter captures query parameters for birth record listing.
type BirthFilter struct {
	Search       string
	Gender       string
	DeliveryType string
	FromDate     string
	ToDate       string
	DoctorID     string
}

// DeathFilter captures query parameters for death record listing.
type DeathFilter struct {
	Search       string
	Gender       string
	PlaceOfDeath string
	FromDate     string
	ToDate       string
	DoctorID     string
}

// Repository defines operations on birth and death records.
type Repository interface {
	CreateBirth(record *models.BirthRecord, registerNewborn bool) error
	ListBirths(filter BirthFilter, page, limit int) ([]models.BirthRecord, int64, error)
	GetBirthByID(id uuid.UUID) (*models.BirthRecord, error)
	UpdateBirth(record *models.BirthRecord) error
	DeleteBirth(id uuid.UUID) error

	CreateDeath(record *models.DeathRecord, autoDischargeIPD bool, currentUserID uuid.UUID) error
	ListDeaths(filter DeathFilter, page, limit int) ([]models.DeathRecord, int64, error)
	GetDeathByID(id uuid.UUID) (*models.DeathRecord, error)
	UpdateDeath(record *models.DeathRecord) error
	DeleteDeath(id uuid.UUID) error

	GetMotherActiveAdmission(patientID uuid.UUID) (*models.Admission, error)
}

type repository struct {
	db *gorm.DB
}

// NewRepository creates a new vital records repository.
func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

func (r *repository) CreateBirth(record *models.BirthRecord, registerNewborn bool) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		year := record.BirthDate.Year()
		if year <= 1900 {
			year = time.Now().Year()
		}

		// 1. Generate Case Number atomically: BR-YYYY-XXXX
		var counter models.BirthRecordCounter
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("year = ?", year).
			First(&counter).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				counter = models.BirthRecordCounter{Year: year, LastNumber: 0}
				if err := tx.Create(&counter).Error; err != nil {
					return fmt.Errorf("failed to initialize birth counter: %w", err)
				}
				if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
					Where("year = ?", year).First(&counter).Error; err != nil {
					return err
				}
			} else {
				return fmt.Errorf("failed to lock birth counter: %w", err)
			}
		}

		counter.LastNumber++
		if err := tx.Model(&models.BirthRecordCounter{}).
			Where("year = ?", year).
			Update("last_number", counter.LastNumber).Error; err != nil {
			return fmt.Errorf("failed to increment birth counter: %w", err)
		}
		record.CaseNumber = fmt.Sprintf("BR-%d-%04d", year, counter.LastNumber)

		// Default child name if blank
		if record.ChildName == "" {
			record.ChildName = fmt.Sprintf("Baby of %s", record.MotherName)
		}

		// 2. Optionally register newborn as a formal Patient
		if registerNewborn && record.NewbornPatientID == nil {
			var uhidCounter models.UHIDCounter
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
				Where("year = ?", year).
				First(&uhidCounter).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					uhidCounter = models.UHIDCounter{Year: year, LastNumber: 0}
					if err := tx.Create(&uhidCounter).Error; err != nil {
						return fmt.Errorf("failed to initialize uhid counter: %w", err)
					}
					if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
						Where("year = ?", year).First(&uhidCounter).Error; err != nil {
						return err
					}
				} else {
					return fmt.Errorf("failed to lock uhid counter: %w", err)
				}
			}

			uhidCounter.LastNumber++
			if err := tx.Model(&models.UHIDCounter{}).
				Where("year = ?", year).
				Update("last_number", uhidCounter.LastNumber).Error; err != nil {
				return fmt.Errorf("failed to increment uhid counter: %w", err)
			}

			newbornUHID := fmt.Sprintf("%d%06d", year, uhidCounter.LastNumber)
			guardianName := record.FatherName
			guardianRelation := "Father"
			if guardianName == "" {
				guardianName = record.MotherName
				guardianRelation = "Mother"
			}

			newbornPatient := models.Patient{
				UHID:                     newbornUHID,
				FullName:                 record.ChildName,
				Gender:                   record.Gender,
				DOB:                      &record.BirthDate,
				Age:                      0,
				BloodGroup:               record.BloodGroup,
				EmergencyContactName:     guardianName,
				EmergencyContactRelation: guardianRelation,
				EmergencyContact:         record.ContactMobile,
				Mobile:                   record.ContactMobile,
				Address:                  record.Address,
				RegistrationType:         models.RegistrationTypeWalkIn,
				RegisteredByUserID:       record.CreatedByUserID,
				IsActive:                 true,
			}
			if err := tx.Create(&newbornPatient).Error; err != nil {
				return fmt.Errorf("failed to register newborn patient: %w", err)
			}

			record.NewbornPatientID = &newbornPatient.ID
			record.NewbornUHID = newbornPatient.UHID
		}

		if err := tx.Create(record).Error; err != nil {
			return fmt.Errorf("failed to save birth record: %w", err)
		}
		return nil
	})
}

func (r *repository) ListBirths(f BirthFilter, page, limit int) ([]models.BirthRecord, int64, error) {
	var records []models.BirthRecord
	var total int64

	q := r.db.Model(&models.BirthRecord{}).Where("deleted_at IS NULL")

	if f.Search != "" {
		like := "%" + f.Search + "%"
		q = q.Where("case_number ILIKE ? OR child_name ILIKE ? OR mother_name ILIKE ? OR father_name ILIKE ? OR contact_mobile ILIKE ?",
			like, like, like, like, like)
	}
	if f.Gender != "" {
		q = q.Where("gender = ?", f.Gender)
	}
	if f.DeliveryType != "" {
		q = q.Where("delivery_type = ?", f.DeliveryType)
	}
	if f.FromDate != "" {
		q = q.Where("birth_date >= ?", f.FromDate)
	}
	if f.ToDate != "" {
		q = q.Where("birth_date <= ?", f.ToDate)
	}
	if f.DoctorID != "" {
		q = q.Where("doctor_id = ?", f.DoctorID)
	}

	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	offset := (page - 1) * limit
	if err := q.Preload("Doctor.User").
		Preload("MotherPatient").
		Preload("NewbornPatient").
		Preload("CreatedBy").
		Order("birth_date DESC, created_at DESC").
		Offset(offset).
		Limit(limit).
		Find(&records).Error; err != nil {
		return nil, 0, err
	}

	return records, total, nil
}

func (r *repository) GetBirthByID(id uuid.UUID) (*models.BirthRecord, error) {
	var record models.BirthRecord
	err := r.db.Preload("Doctor.User").
		Preload("MotherPatient").
		Preload("MotherAdmission.Bed.Ward").
		Preload("NewbornPatient").
		Preload("CreatedBy").
		First(&record, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &record, nil
}

func (r *repository) UpdateBirth(record *models.BirthRecord) error {
	return r.db.Save(record).Error
}

func (r *repository) DeleteBirth(id uuid.UUID) error {
	return r.db.Delete(&models.BirthRecord{}, "id = ?", id).Error
}

func (r *repository) CreateDeath(record *models.DeathRecord, autoDischargeIPD bool, currentUserID uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		// 1. Prevent duplicate death records for the same patient
		if record.PatientID != nil {
			var count int64
			if err := tx.Model(&models.DeathRecord{}).
				Where("patient_id = ? AND deleted_at IS NULL", *record.PatientID).
				Count(&count).Error; err != nil {
				return err
			}
			if count > 0 {
				return errors.New("a death record already exists for this patient")
			}
		}

		year := record.DeathDate.Year()
		if year <= 1900 {
			year = time.Now().Year()
		}

		// 2. Generate Case Number: DR-YYYY-XXXX
		var counter models.DeathRecordCounter
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("year = ?", year).
			First(&counter).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				counter = models.DeathRecordCounter{Year: year, LastNumber: 0}
				if err := tx.Create(&counter).Error; err != nil {
					return fmt.Errorf("failed to initialize death counter: %w", err)
				}
				if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
					Where("year = ?", year).First(&counter).Error; err != nil {
					return err
				}
			} else {
				return fmt.Errorf("failed to lock death counter: %w", err)
			}
		}

		counter.LastNumber++
		if err := tx.Model(&models.DeathRecordCounter{}).
			Where("year = ?", year).
			Update("last_number", counter.LastNumber).Error; err != nil {
			return fmt.Errorf("failed to increment death counter: %w", err)
		}
		record.CaseNumber = fmt.Sprintf("DR-%d-%04d", year, counter.LastNumber)

		// 3. Integrate with IPD Admission transactionally if applicable
		if record.AdmissionID != nil && autoDischargeIPD {
			var admission models.Admission
			if err := tx.First(&admission, "id = ?", *record.AdmissionID).Error; err != nil {
				return fmt.Errorf("ipd admission not found: %w", err)
			}

			// Validate patient ID matches
			if record.PatientID != nil && admission.PatientID != *record.PatientID {
				return errors.New("the selected ipd admission does not belong to this patient")
			}

			if admission.Status == models.AdmissionAdmitted {
				now := record.DeathDate
				admission.Status = models.AdmissionDischarged
				admission.DischargedAt = &now
				admission.DischargedByUserID = &currentUserID
				if err := tx.Save(&admission).Error; err != nil {
					return fmt.Errorf("failed to update admission status: %w", err)
				}

				if admission.BedID != nil {
					if err := tx.Model(&models.AdmissionBed{}).
						Where("admission_id = ? AND to_date IS NULL", admission.ID).
						Update("to_date", now).Error; err != nil {
						return fmt.Errorf("failed to close bed assignment: %w", err)
					}
					if err := tx.Model(&models.Bed{}).
						Where("id = ?", *admission.BedID).
						Update("status", models.BedAvailable).Error; err != nil {
						return fmt.Errorf("failed to release bed: %w", err)
					}
				}

				// Create discharge summary with EXPIRED
				summary := models.DischargeSummary{
					AdmissionID:          admission.ID,
					DischargeType:        models.DischargeTypeExpired,
					DischargeTime:        record.DeathTime,
					FinalDiagnosis:       record.CauseOfDeathPrimary,
					Summary:              fmt.Sprintf("Patient expired on %s at %s. Primary cause: %s. Secondary: %s", record.DeathDate.Format("2006-01-02"), record.DeathTime, record.CauseOfDeathPrimary, record.CauseOfDeathSecondary),
					FollowUpInstructions: "Hospital mortality intimation issued.",
					DischargeNotes:       record.Notes,
				}

				var existingSummary models.DischargeSummary
				if err := tx.Where("admission_id = ?", admission.ID).First(&existingSummary).Error; errors.Is(err, gorm.ErrRecordNotFound) {
					if err := tx.Create(&summary).Error; err != nil {
						return fmt.Errorf("failed to create discharge summary: %w", err)
					}
				}
			}
			record.AdmissionNo = admission.AdmissionNo
		}

		if err := tx.Create(record).Error; err != nil {
			return fmt.Errorf("failed to save death record: %w", err)
		}
		return nil
	})
}

func (r *repository) ListDeaths(f DeathFilter, page, limit int) ([]models.DeathRecord, int64, error) {
	var records []models.DeathRecord
	var total int64

	q := r.db.Model(&models.DeathRecord{}).Where("deleted_at IS NULL")

	if f.Search != "" {
		like := "%" + f.Search + "%"
		q = q.Where("case_number ILIKE ? OR patient_name ILIKE ? OR patient_uhid ILIKE ? OR guardian_name ILIKE ? OR contact_mobile ILIKE ?",
			like, like, like, like, like)
	}
	if f.Gender != "" {
		q = q.Where("gender = ?", f.Gender)
	}
	if f.PlaceOfDeath != "" {
		q = q.Where("place_of_death = ?", f.PlaceOfDeath)
	}
	if f.FromDate != "" {
		q = q.Where("death_date >= ?", f.FromDate)
	}
	if f.ToDate != "" {
		q = q.Where("death_date <= ?", f.ToDate)
	}
	if f.DoctorID != "" {
		q = q.Where("doctor_id = ?", f.DoctorID)
	}

	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	offset := (page - 1) * limit
	if err := q.Preload("Doctor.User").
		Preload("Patient").
		Preload("Admission.Bed.Ward").
		Preload("CreatedBy").
		Order("death_date DESC, created_at DESC").
		Offset(offset).
		Limit(limit).
		Find(&records).Error; err != nil {
		return nil, 0, err
	}

	return records, total, nil
}

func (r *repository) GetDeathByID(id uuid.UUID) (*models.DeathRecord, error) {
	var record models.DeathRecord
	err := r.db.Preload("Doctor.User").
		Preload("Patient").
		Preload("Admission.Bed.Ward").
		Preload("CreatedBy").
		First(&record, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &record, nil
}

func (r *repository) UpdateDeath(record *models.DeathRecord) error {
	return r.db.Save(record).Error
}

func (r *repository) DeleteDeath(id uuid.UUID) error {
	return r.db.Delete(&models.DeathRecord{}, "id = ?", id).Error
}

func (r *repository) GetMotherActiveAdmission(patientID uuid.UUID) (*models.Admission, error) {
	var a models.Admission
	err := r.db.Preload("Bed.Ward").
		Where("patient_id = ? AND status = ? AND deleted_at IS NULL", patientID, models.AdmissionAdmitted).
		Order("created_at DESC").
		First(&a).Error
	if err != nil {
		return nil, err
	}
	return &a, nil
}
