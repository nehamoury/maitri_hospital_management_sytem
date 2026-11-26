package appointments

import (
	"errors"
	"fmt"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ErrNotFound is returned when an appointment id doesn't match any row.
var ErrNotFound = errors.New("appointment not found")

// ErrSlotAlreadyBooked is returned when a slot is already claimed by a
// non-cancelled appointment for the same doctor on the same day.
var ErrSlotAlreadyBooked = errors.New("appointment slot already booked")

// ErrTokenLimitReached is returned when a doctor already has 30 tokens
// (appointments + encounters combined) on the requested day.
var ErrTokenLimitReached = errors.New("daily token limit reached (30) for this doctor")
var ErrDoctorOnLeave = errors.New("doctor is on approved leave for this date")
var ErrDoctorNotScheduled = errors.New("doctor is not scheduled for this date/time")

// ErrDepartmentDoctorMismatch is returned when the requested department does
// not match the selected doctor's own department.
var ErrDepartmentDoctorMismatch = errors.New("selected doctor does not belong to the selected department")

// ErrPatientUnavailable is returned when booking references an unknown or
// deactivated patient record.
var ErrPatientUnavailable = errors.New("patient not found or inactive")

// Repository is the data-access layer for appointments.
type Repository interface {
	CreateWithToken(appt *models.Appointment, expectedDepartmentID *uuid.UUID) error
	FindAll(doctorID, patientID *uuid.UUID, date *time.Time, scope *models.DataScope) ([]models.Appointment, error)
	FindByID(id uuid.UUID, scope *models.DataScope) (*models.Appointment, error)
	UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Appointment, error)
	CountOnDate(day time.Time) (int64, error)
	FindOrCreatePatient(fullName, mobile, email string) (*models.Patient, error)
	GetSystemUserID() (uuid.UUID, error)
	CountSlotsOnDay(doctorID uuid.UUID, dayStart, dayEnd time.Time) (map[string]int64, error)
	GetDoctorSchedulesAndLeaves(doctorID uuid.UUID, day time.Time) ([]models.DoctorSchedule, []models.DoctorLeave, error)
}

// PatientRepository is the subset of the patients data layer that public
// booking needs. It stays tiny so the appointments package does not
// couple itself to the full patients module, and new-patient creation is
// guaranteed to go through the canonical UHID-generation transaction.
type PatientRepository interface {
	FindActiveByMobile(mobile string) ([]models.Patient, error)
	FindOrCreateByMobile(fullName, mobile, email string, registeredByUserID uuid.UUID) (*models.Patient, error)
}

type repository struct {
	db          *gorm.DB
	patientRepo PatientRepository
}

// NewRepository builds a Repository backed by GORM/PostgreSQL. The
// patientRepo dependency is the patients module (or any implementation of
// PatientRepository) used for patient reuse/creation during public booking.
func NewRepository(db *gorm.DB, patientRepo PatientRepository) Repository {
	return &repository{db: db, patientRepo: patientRepo}
}

// CreateWithToken assigns the next sequential token number for
// (DoctorID, AppointmentDate) and creates the appointment, all inside a
// transaction that row-locks the doctor record for the duration — this
// serializes concurrent booking requests for the same doctor so two
// patients can never receive the same token for the same day, and the
// same time slot is never double-booked (a slot is single-occupancy per
// doctor per day regardless of how the request arrives, including the
// public no-auth booking endpoint). It also validates that the patient is
// active and, when supplied, that the department matches the doctor.
func (r *repository) CreateWithToken(appt *models.Appointment, expectedDepartmentID *uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var doctor models.Doctor
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&doctor, "id = ?", appt.DoctorID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("doctor not found")
			}
			return err
		}
		// A department selection must agree with the doctor's own department;
		// otherwise reception can book a patient under the wrong specialist.
		if expectedDepartmentID != nil && *expectedDepartmentID != doctor.DepartmentID {
			return ErrDepartmentDoctorMismatch
		}
		var patient models.Patient
		if err := tx.Where("is_active = ?", true).First(&patient, "id = ?", appt.PatientID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrPatientUnavailable
			}
			return err
		}

		dayStart := time.Date(
			appt.AppointmentDate.Year(), appt.AppointmentDate.Month(), appt.AppointmentDate.Day(),
			0, 0, 0, 0, appt.AppointmentDate.Location(),
		)
		dayEnd := dayStart.Add(24 * time.Hour)

		// Block new bookings when the doctor is on an approved leave covering
		// this date. Half-day leaves only block the relevant half of the day.
		var leaves []models.DoctorLeave
		if err := tx.Where("doctor_id = ? AND status = ? AND from_date <= ? AND to_date >= ?",
			appt.DoctorID, "APPROVED", dayStart, dayStart).Find(&leaves).Error; err == nil {
			for _, lv := range leaves {
				switch lv.LeaveType {
				case "FULL_DAY", "EMERGENCY", "ADVANCE":
					return ErrDoctorOnLeave
				case "FIRST_HALF":
					if appt.TimeSlot == "" {
						return ErrDoctorOnLeave
					}
					slotHour := 0
					fmt.Sscanf(appt.TimeSlot, "%d", &slotHour)
					if slotHour < 12 {
						return ErrDoctorOnLeave
					}
				case "SECOND_HALF":
					if appt.TimeSlot == "" {
						return ErrDoctorOnLeave
					}
					slotHour := 0
					fmt.Sscanf(appt.TimeSlot, "%d", &slotHour)
					if slotHour >= 12 {
						return ErrDoctorOnLeave
					}
				}
			}
		}

		// Enforce weekly working schedule when configured. Doctors with no
		// schedule rows are treated as unrestricted (backward compatible).
		var scheds []models.DoctorSchedule
		if err := tx.Where("doctor_id = ? AND is_active = ?", appt.DoctorID, true).Find(&scheds).Error; err == nil && len(scheds) > 0 {
			dayScheds := make([]models.DoctorSchedule, 0)
			for _, sc := range scheds {
				if sc.Weekday == int(dayStart.Weekday()) {
					dayScheds = append(dayScheds, sc)
				}
			}
			if len(dayScheds) == 0 {
				return ErrDoctorNotScheduled
			}
			if appt.TimeSlot != "" {
				slotT, err := time.Parse("15:04", appt.TimeSlot)
				if err == nil {
					ok := false
					for _, sc := range dayScheds {
						st, _ := time.Parse("15:04", sc.StartTime)
						et, _ := time.Parse("15:04", sc.EndTime)
						if !slotT.Before(st) && slotT.Before(et) {
							ok = true
							break
						}
					}
					if !ok {
						return ErrDoctorNotScheduled
					}
				}
			}
		}

		// Slot uniqueness — a non-cancelled appointment already holding this
		// doctor + day + time slot rejects the booking. Skipped when no slot
		// is requested (legacy/backward-compatible bookings still work).
		if appt.TimeSlot != "" {
			var slotExists int64
			if err := tx.Model(&models.Appointment{}).
				Where("doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status != ? AND LOWER(time_slot) = LOWER(?)",
					appt.DoctorID, dayStart, dayEnd, models.AppointmentCancelled, appt.TimeSlot).
				Count(&slotExists).Error; err != nil {
				return err
			}
			if slotExists > 0 {
				return ErrSlotAlreadyBooked
			}
		}

		var maxToken int
		row := tx.Model(&models.Appointment{}).
			Select("COALESCE(MAX(token_number), 0)").
			Where("doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status != ?",
				appt.DoctorID, dayStart, dayEnd, models.AppointmentCancelled).
			Row()
		if err := row.Scan(&maxToken); err != nil {
			return err
		}

		// Single source of truth: appointments and encounters share one
		// token counter per doctor per day.
		var encMax int
		encRow := tx.Raw(
			"SELECT COALESCE(MAX(token_number), 0) FROM encounters WHERE doctor_id = ? AND visit_date >= ? AND visit_date < ? AND deleted_at IS NULL",
			appt.DoctorID, dayStart, dayEnd).Row()
		if err := encRow.Scan(&encMax); err != nil {
			return err
		}
		if encMax > maxToken {
			maxToken = encMax
		}

		// Hospital daily token cap: 30 per doctor per day.
		if maxToken >= 30 {
			return ErrTokenLimitReached
		}

		appt.TokenNumber = maxToken + 1
		appt.Status = models.AppointmentScheduled
		appt.AppointmentDate = dayStart

		return tx.Create(appt).Error
	})
}

func (r *repository) FindAll(doctorID, patientID *uuid.UUID, date *time.Time, scope *models.DataScope) ([]models.Appointment, error) {
	query := r.db.Preload("Patient").Preload("Doctor.User").Order("appointment_date desc, token_number asc")
	if scope != nil && scope.DoctorID != nil {
		// A doctor only ever sees their own appointment queue.
		query = query.Where("appointments.doctor_id = ?", *scope.DoctorID)
	}
	if doctorID != nil {
		query = query.Where("doctor_id = ?", *doctorID)
	}
	if patientID != nil {
		query = query.Where("patient_id = ?", *patientID)
	}
	if date != nil {
		dayStart := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, date.Location())
		dayEnd := dayStart.Add(24 * time.Hour)
		query = query.Where("appointment_date >= ? AND appointment_date < ?", dayStart, dayEnd)
	}
	var appts []models.Appointment
	err := query.Find(&appts).Error
	return appts, err
}

func (r *repository) FindByID(id uuid.UUID, scope *models.DataScope) (*models.Appointment, error) {
	var appt models.Appointment
	query := r.db.Preload("Patient").Preload("Doctor.User").Where("id = ?", id)
	if scope != nil && scope.DoctorID != nil {
		query = query.Where("doctor_id = ?", *scope.DoctorID)
	}
	err := query.First(&appt).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &appt, err
}

func (r *repository) UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Appointment, error) {
	query := r.db.Model(&models.Appointment{}).Where("id = ?", id)
	if scope != nil && scope.DoctorID != nil {
		query = query.Where("doctor_id = ?", *scope.DoctorID)
	}
	result := query.Update("status", status)
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrNotFound
	}
	return r.FindByID(id, scope)
}

func (r *repository) CountOnDate(day time.Time) (int64, error) {
	dayStart := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, day.Location())
	dayEnd := dayStart.Add(24 * time.Hour)
	var count int64
	err := r.db.Model(&models.Appointment{}).
		Where("appointment_date >= ? AND appointment_date < ? AND status != ?", dayStart, dayEnd, models.AppointmentCancelled).
		Count(&count).Error
	return count, err
}

// FindOrCreatePatient delegates to the patients module's canonical
// find-or-create path, which reuses an existing patient by mobile or
// registers a new one through CreateWithUHID. This package no longer
// embeds its own copy of the UHID counter logic, so the row-locked
// counter in patients.CreateWithUHID stays the single source of truth.
func (r *repository) FindOrCreatePatient(fullName, mobile, email string) (*models.Patient, error) {
	systemUserID, err := r.GetSystemUserID()
	if err != nil {
		return nil, err
	}
	return r.patientRepo.FindOrCreateByMobile(fullName, mobile, email, systemUserID)
}

func (r *repository) GetSystemUserID() (uuid.UUID, error) {
	var user models.User
	if err := r.db.Where("email = ?", "admin@ahms.local").First(&user).Error; err != nil {
		return uuid.Nil, fmt.Errorf("system user not found")
	}
	return user.ID, nil
}

// CountSlotsOnDay returns how many non-cancelled appointments each time
// slot carries for a doctor on a single day. Slots with no bookings are
// simply absent from the map (their count is treated as zero).
func (r *repository) CountSlotsOnDay(doctorID uuid.UUID, dayStart, dayEnd time.Time) (map[string]int64, error) {
	type slotRow struct {
		Slot string
		C    int64
	}
	var rows []slotRow
	err := r.db.Model(&models.Appointment{}).
		Select("time_slot AS slot, COUNT(*) AS c").
		Where("doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status != ? AND time_slot <> ''",
			doctorID, dayStart, dayEnd, models.AppointmentCancelled).
		Group("time_slot").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	counts := make(map[string]int64, len(rows))
	for _, row := range rows {
		counts[row.Slot] = row.C
	}
	return counts, nil
}

// GetDoctorSchedulesAndLeaves returns the doctor's active schedules and approved leaves
// covering the given calendar day.
func (r *repository) GetDoctorSchedulesAndLeaves(doctorID uuid.UUID, day time.Time) ([]models.DoctorSchedule, []models.DoctorLeave, error) {
	dayStart := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, day.Location())
	dayEnd := dayStart.Add(24 * time.Hour)

	var scheds []models.DoctorSchedule
	if err := r.db.Where("doctor_id = ? AND is_active = ?", doctorID, true).Find(&scheds).Error; err != nil {
		return nil, nil, err
	}

	var leaves []models.DoctorLeave
	if err := r.db.Where("doctor_id = ? AND status = ? AND from_date < ? AND to_date >= ?",
		doctorID, models.LeaveStatusApproved, dayEnd, dayStart).Find(&leaves).Error; err != nil {
		return nil, nil, err
	}

	return scheds, leaves, nil
}
