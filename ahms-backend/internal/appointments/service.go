package appointments

import (
	"fmt"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// Service contains appointment business logic.
type Service interface {
	Book(req CreateAppointmentRequest, bookedByUserID uuid.UUID) (*models.Appointment, error)
	PublicBook(req PublicAppointmentRequest) (*models.Appointment, error)
	List(doctorID, patientID *uuid.UUID, date *time.Time, scope *models.DataScope) ([]models.Appointment, error)
	GetByID(id uuid.UUID, scope *models.DataScope) (*models.Appointment, error)
	UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Appointment, error)
	Slots(doctorID uuid.UUID, day time.Time) ([]SlotAvailability, error)
}

type service struct {
	repo Repository
}

// NewService builds a Service.
func NewService(repo Repository) Service {
	return &service{repo: repo}
}

func (s *service) Book(req CreateAppointmentRequest, bookedByUserID uuid.UUID) (*models.Appointment, error) {
	patientID, err := uuid.Parse(req.PatientID)
	if err != nil {
		return nil, err
	}
	doctorID, err := uuid.Parse(req.DoctorID)
	if err != nil {
		return nil, err
	}
	date, err := time.Parse("2006-01-02", req.AppointmentDate)
	if err != nil {
		return nil, err
	}
	var departmentID *uuid.UUID
	if req.DepartmentID != "" {
		deptID, err := uuid.Parse(req.DepartmentID)
		if err != nil {
			return nil, err
		}
		departmentID = &deptID
	}

	appt := &models.Appointment{
		PatientID:       patientID,
		DoctorID:        doctorID,
		AppointmentDate: date,
		Reason:          req.Reason,
		TimeSlot:        req.TimeSlot,
		BookedByUserID:  bookedByUserID,
	}

	if err := s.repo.CreateWithToken(appt, departmentID); err != nil {
		return nil, err
	}

	return s.repo.FindByID(appt.ID, nil)
}

func (s *service) PublicBook(req PublicAppointmentRequest) (*models.Appointment, error) {
	doctorID, err := uuid.Parse(req.DoctorID)
	if err != nil {
		return nil, err
	}
	date, err := time.Parse("2006-01-02", req.AppointmentDate)
	if err != nil {
		return nil, err
	}

	patient, err := s.repo.FindOrCreatePatient(req.FullName, req.Mobile, req.Email)
	if err != nil {
		return nil, err
	}

	systemUserID, err := s.repo.GetSystemUserID()
	if err != nil {
		return nil, err
	}

	appt := &models.Appointment{
		PatientID:       patient.ID,
		DoctorID:        doctorID,
		AppointmentDate: date,
		Reason:          req.Reason,
		TimeSlot:        req.TimeSlot,
		BookedByUserID:  systemUserID,
	}

	if err := s.repo.CreateWithToken(appt, nil); err != nil {
		return nil, err
	}

	return s.repo.FindByID(appt.ID, nil)
}

func (s *service) List(doctorID, patientID *uuid.UUID, date *time.Time, scope *models.DataScope) ([]models.Appointment, error) {
	return s.repo.FindAll(doctorID, patientID, date, scope)
}

func (s *service) GetByID(id uuid.UUID, scope *models.DataScope) (*models.Appointment, error) {
	return s.repo.FindByID(id, scope)
}

func (s *service) UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Appointment, error) {
	return s.repo.UpdateStatus(id, status, scope)
}

// Slots returns the standard OPD grid with live availability for the
// given doctor and day, enforcing working schedule, approved leaves, and existing bookings.
func (s *service) Slots(doctorID uuid.UUID, day time.Time) ([]SlotAvailability, error) {
	dayStart := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, day.Location())
	dayEnd := dayStart.Add(24 * time.Hour)

	booked, err := s.repo.CountSlotsOnDay(doctorID, dayStart, dayEnd)
	if err != nil {
		return nil, err
	}

	scheds, leaves, err := s.repo.GetDoctorSchedulesAndLeaves(doctorID, day)
	if err != nil {
		return nil, err
	}

	weekday := int(day.Weekday())
	var dayScheds []models.DoctorSchedule
	for _, sc := range scheds {
		if sc.Weekday == weekday && sc.IsActive {
			dayScheds = append(dayScheds, sc)
		}
	}
	doctorHasConfiguredSchedule := len(scheds) > 0

	slots := make([]SlotAvailability, 0, len(StandardSlotSchedule))
	for _, slot := range StandardSlotSchedule {
		available := booked[slot] == 0

		// 1. If doctor has configured working schedules, enforce that slot is within a working session
		if available && doctorHasConfiguredSchedule {
			if len(dayScheds) == 0 {
				available = false // Day off
			} else {
				slotT, err := time.Parse("15:04", slot)
				if err == nil {
					inSession := false
					for _, sc := range dayScheds {
						st, _ := time.Parse("15:04", sc.StartTime)
						et, _ := time.Parse("15:04", sc.EndTime)
						if !slotT.Before(st) && slotT.Before(et) {
							inSession = true
							break
						}
					}
					if !inSession {
						available = false
					}
				}
			}
		}

		// 2. Block slots during approved leaves
		if available && len(leaves) > 0 {
			for _, lv := range leaves {
				switch lv.LeaveType {
				case "FULL_DAY", "EMERGENCY", "ADVANCE":
					available = false
				case "FIRST_HALF":
					slotHour := 0
					fmt.Sscanf(slot, "%d", &slotHour)
					if slotHour < 12 {
						available = false
					}
				case "SECOND_HALF":
					slotHour := 0
					fmt.Sscanf(slot, "%d", &slotHour)
					if slotHour >= 12 {
						available = false
					}
				}
				if !available {
					break
				}
			}
		}

		slots = append(slots, SlotAvailability{
			Slot:      slot,
			Available: available,
		})
	}
	return slots, nil
}
