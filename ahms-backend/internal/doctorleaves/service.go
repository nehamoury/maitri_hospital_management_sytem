package doctorleaves

import (
	"errors"
	"fmt"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Service interface {
	CreateSchedule(req CreateScheduleRequest) (*models.DoctorSchedule, error)
	ListSchedules(doctorID string) ([]models.DoctorSchedule, error)
	GetSchedule(id string) (*models.DoctorSchedule, error)
	UpdateSchedule(id string, req UpdateScheduleRequest) (*models.DoctorSchedule, error)
	DeleteSchedule(id string) error
	SyncSchedules(req SyncSchedulesRequest) ([]models.DoctorSchedule, error)
	GetScheduleStats(doctorID string) (*ScheduleStatsResponse, error)
	DoctorProfileByUserID(userID uuid.UUID) (*models.Doctor, error)

	ApplyLeave(req ApplyLeaveRequest, appliedBy uuid.UUID) (*models.DoctorLeave, error)
	DoctorIDByUserID(userID uuid.UUID) (uuid.UUID, error)
	ListLeaves(doctorID, status, from, to string) ([]models.DoctorLeave, error)
	ApproveLeave(id string, approvedBy uuid.UUID) (*models.DoctorLeave, error)
	RejectLeave(id string, reason string, approvedBy uuid.UUID) (*models.DoctorLeave, error)
	GetHistory(doctorID string) ([]models.DoctorLeave, error)

	Availability(doctorID, from, to string) ([]AvailabilityEntry, error)
	AffectedAppointments(doctorID, from, to string) ([]AffectedAppointment, error)
	ReassignAppointment(id string, req ReassignAppointmentRequest) (*models.Appointment, error)
}

type service struct {
	repo Repository
	db   *gorm.DB
}

func NewService(repo Repository, db *gorm.DB) Service {
	return &service{repo: repo, db: db}
}

func parseDate(s string) (time.Time, error) {
	return time.Parse("2006-01-02", s)
}

func validateTimeFormat(t string) (time.Time, error) {
	parsed, err := time.Parse("15:04", t)
	if err != nil {
		return time.Time{}, fmt.Errorf("invalid time format '%s' (expected HH:MM)", t)
	}
	return parsed, nil
}

func validateScheduleRange(startTime, endTime string) error {
	st, err := validateTimeFormat(startTime)
	if err != nil {
		return err
	}
	et, err := validateTimeFormat(endTime)
	if err != nil {
		return err
	}
	if !st.Before(et) {
		return fmt.Errorf("start time (%s) must be earlier than end time (%s)", startTime, endTime)
	}
	return nil
}

func validateSessionsNoOverlap(items []ScheduleItemInput) error {
	for i := 0; i < len(items); i++ {
		if !items[i].IsActive {
			continue
		}
		if err := validateScheduleRange(items[i].StartTime, items[i].EndTime); err != nil {
			return err
		}
		st1, _ := time.Parse("15:04", items[i].StartTime)
		et1, _ := time.Parse("15:04", items[i].EndTime)

		for j := i + 1; j < len(items); j++ {
			if !items[j].IsActive || items[i].Weekday != items[j].Weekday {
				continue
			}
			st2, _ := time.Parse("15:04", items[j].StartTime)
			et2, _ := time.Parse("15:04", items[j].EndTime)

			if items[i].StartTime == items[j].StartTime && items[i].EndTime == items[j].EndTime {
				return fmt.Errorf("duplicate session %s - %s detected for weekday %d", items[i].StartTime, items[i].EndTime, items[i].Weekday)
			}
			if st1.Before(et2) && st2.Before(et1) {
				return fmt.Errorf("overlapping sessions (%s-%s and %s-%s) on weekday %d",
					items[i].StartTime, items[i].EndTime, items[j].StartTime, items[j].EndTime, items[i].Weekday)
			}
		}
	}
	return nil
}

func (s *service) CreateSchedule(req CreateScheduleRequest) (*models.DoctorSchedule, error) {
	docID, err := uuid.Parse(req.DoctorID)
	if err != nil {
		return nil, err
	}
	if err := validateScheduleRange(req.StartTime, req.EndTime); err != nil {
		return nil, err
	}
	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	// Validate overlap with existing active schedules for this doctor on this weekday
	if isActive {
		existing, err := s.schedulesFor(docID, req.Weekday)
		if err == nil {
			st1, _ := time.Parse("15:04", req.StartTime)
			et1, _ := time.Parse("15:04", req.EndTime)
			for _, ex := range existing {
				st2, _ := time.Parse("15:04", ex.StartTime)
				et2, _ := time.Parse("15:04", ex.EndTime)
				if req.StartTime == ex.StartTime && req.EndTime == ex.EndTime {
					return nil, fmt.Errorf("duplicate session %s - %s exists", req.StartTime, req.EndTime)
				}
				if st1.Before(et2) && st2.Before(et1) {
					return nil, fmt.Errorf("session overlaps with existing schedule (%s-%s)", ex.StartTime, ex.EndTime)
				}
			}
		}
	}

	sch := &models.DoctorSchedule{
		DoctorID:  docID,
		Weekday:   req.Weekday,
		StartTime: req.StartTime,
		EndTime:   req.EndTime,
		IsActive:  isActive,
	}
	if err := s.repo.CreateSchedule(sch); err != nil {
		return nil, err
	}
	return sch, nil
}

func (s *service) ListSchedules(doctorID string) ([]models.DoctorSchedule, error) {
	var did *uuid.UUID
	if doctorID != "" {
		id, err := uuid.Parse(doctorID)
		if err != nil {
			return nil, err
		}
		did = &id
	}
	return s.repo.FindSchedules(did, nil)
}

func (s *service) GetSchedule(id string) (*models.DoctorSchedule, error) {
	uid, err := uuid.Parse(id)
	if err != nil {
		return nil, err
	}
	return s.repo.FindScheduleByID(uid)
}

func (s *service) UpdateSchedule(id string, req UpdateScheduleRequest) (*models.DoctorSchedule, error) {
	uid, err := uuid.Parse(id)
	if err != nil {
		return nil, err
	}
	if err := validateScheduleRange(req.StartTime, req.EndTime); err != nil {
		return nil, err
	}
	sch, err := s.repo.FindScheduleByID(uid)
	if err != nil {
		return nil, err
	}
	sch.Weekday = req.Weekday
	sch.StartTime = req.StartTime
	sch.EndTime = req.EndTime
	if req.IsActive != nil {
		sch.IsActive = *req.IsActive
	}
	if err := s.repo.UpdateSchedule(sch); err != nil {
		return nil, err
	}
	return sch, nil
}

func (s *service) DeleteSchedule(id string) error {
	uid, err := uuid.Parse(id)
	if err != nil {
		return err
	}
	return s.repo.DeleteSchedule(uid)
}

func (s *service) SyncSchedules(req SyncSchedulesRequest) ([]models.DoctorSchedule, error) {
	docID, err := uuid.Parse(req.DoctorID)
	if err != nil {
		return nil, fmt.Errorf("invalid doctor_id: %w", err)
	}
	var doc models.Doctor
	if err := s.db.First(&doc, "id = ?", docID).Error; err != nil {
		return nil, fmt.Errorf("doctor not found: %w", err)
	}

	if err := validateSessionsNoOverlap(req.Schedules); err != nil {
		return nil, err
	}

	tx := s.db.Begin()
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	// Delete existing schedules for this doctor
	if err := tx.Where("doctor_id = ?", docID).Delete(&models.DoctorSchedule{}).Error; err != nil {
		tx.Rollback()
		return nil, fmt.Errorf("failed to clear existing schedules: %w", err)
	}

	// Insert new schedules
	for _, item := range req.Schedules {
		sch := models.DoctorSchedule{
			DoctorID:  docID,
			Weekday:   item.Weekday,
			StartTime: item.StartTime,
			EndTime:   item.EndTime,
			IsActive:  item.IsActive,
		}
		if err := tx.Create(&sch).Error; err != nil {
			tx.Rollback()
			return nil, fmt.Errorf("failed to create schedule: %w", err)
		}
	}

	if err := tx.Commit().Error; err != nil {
		return nil, err
	}

	return s.ListSchedules(req.DoctorID)
}

func (s *service) GetScheduleStats(doctorID string) (*ScheduleStatsResponse, error) {
	var totalDocs int64
	var inactiveDocs int64
	var docsWithSched int64

	var scoped *uuid.UUID
	if doctorID != "" {
		id, err := uuid.Parse(doctorID)
		if err != nil {
			return nil, err
		}
		scoped = &id
	}

	docQ := s.db.Model(&models.Doctor{})
	schedQ := s.db.Model(&models.DoctorSchedule{}).Where("is_active = ?", true)
	if scoped != nil {
		docQ = docQ.Where("id = ?", *scoped)
		schedQ = schedQ.Where("doctor_id = ?", *scoped)
	}
	if err := docQ.Count(&totalDocs).Error; err != nil {
		return nil, err
	}
	if err := docQ.Where("is_active = ?", false).Count(&inactiveDocs).Error; err != nil {
		return nil, err
	}
	if err := schedQ.Distinct("doctor_id").Count(&docsWithSched).Error; err != nil {
		return nil, err
	}

	return &ScheduleStatsResponse{
		TotalDoctors:           totalDocs,
		DoctorsWithSchedule:    docsWithSched,
		DoctorsWithoutSchedule: totalDocs - docsWithSched,
		InactiveDoctors:        inactiveDocs,
	}, nil
}

func (s *service) DoctorProfileByUserID(userID uuid.UUID) (*models.Doctor, error) {
	var d models.Doctor
	if err := s.db.Preload("User").Preload("Department").Where("user_id = ?", userID).First(&d).Error; err != nil {
		return nil, errors.New("doctor profile not found for this account")
	}
	return &d, nil
}

func (s *service) DoctorIDByUserID(userID uuid.UUID) (uuid.UUID, error) {
	var d models.Doctor
	if err := s.db.Where("user_id = ?", userID).First(&d).Error; err != nil {
		return uuid.Nil, errors.New("doctor profile not found for this user")
	}
	return d.ID, nil
}

func (s *service) ApplyLeave(req ApplyLeaveRequest, appliedBy uuid.UUID) (*models.DoctorLeave, error) {
	docID, err := uuid.Parse(req.DoctorID)
	if err != nil {
		return nil, err
	}
	from, err := parseDate(req.FromDate)
	if err != nil {
		return nil, err
	}
	to, err := parseDate(req.ToDate)
	if err != nil {
		return nil, err
	}
	if to.Before(from) {
		return nil, errors.New("to_date must be on or after from_date")
	}
	// Overlapping leave validation.
	var existing []models.DoctorLeave
	if err := s.db.Where("doctor_id = ? AND status IN (?,?) AND from_date <= ? AND to_date >= ?", docID, models.LeaveStatusPending, models.LeaveStatusApproved, to, from).Find(&existing).Error; err == nil && len(existing) > 0 {
		return nil, errors.New("overlapping leave request already exists")
	}
	lt := req.LeaveType
	switch lt {
	case models.LeaveTypeFullDay, models.LeaveTypeFirstHalf, models.LeaveTypeSecondHalf, models.LeaveTypeEmergency, models.LeaveTypeAdvance:
	default:
		return nil, errors.New("invalid leave_type")
	}
	ab := appliedBy
	l := &models.DoctorLeave{
		DoctorID:        docID,
		LeaveType:       lt,
		FromDate:        from,
		ToDate:          to,
		Reason:          req.Reason,
		Status:          models.LeaveStatusPending,
		AppliedByUserID: &ab,
	}
	if err := s.repo.CreateLeave(l); err != nil {
		return nil, err
	}
	created, err := s.repo.FindLeaveByID(l.ID)
	if err != nil {
		return l, nil
	}
	return created, nil
}

func (s *service) ListLeaves(doctorID, status, from, to string) ([]models.DoctorLeave, error) {
	var did *uuid.UUID
	if doctorID != "" {
		id, err := uuid.Parse(doctorID)
		if err != nil {
			return nil, err
		}
		did = &id
	}
	var f, t *time.Time
	if from != "" {
		d, err := parseDate(from)
		if err != nil {
			return nil, err
		}
		f = &d
	}
	if to != "" {
		d, err := parseDate(to)
		if err != nil {
			return nil, err
		}
		t = &d
	}
	return s.repo.FindLeaves(did, status, f, t)
}

func (s *service) ApproveLeave(id string, approvedBy uuid.UUID) (*models.DoctorLeave, error) {
	uid, err := uuid.Parse(id)
	if err != nil {
		return nil, err
	}
	l, err := s.repo.FindLeaveByID(uid)
	if err != nil {
		return nil, err
	}
	if l.Status != models.LeaveStatusPending {
		return nil, errors.New("leave is not pending")
	}
	if l.AppliedByUserID != nil && *l.AppliedByUserID == approvedBy {
		return nil, errors.New("cannot approve your own leave")
	}
	now := time.Now()
	l.Status = models.LeaveStatusApproved
	l.ApprovedByUserID = &approvedBy
	l.ApprovedAt = &now
	if err := s.repo.UpdateLeave(l); err != nil {
		return nil, err
	}
	return l, nil
}

func (s *service) RejectLeave(id string, reason string, approvedBy uuid.UUID) (*models.DoctorLeave, error) {
	uid, err := uuid.Parse(id)
	if err != nil {
		return nil, err
	}
	l, err := s.repo.FindLeaveByID(uid)
	if err != nil {
		return nil, err
	}
	if l.Status != models.LeaveStatusPending {
		return nil, errors.New("leave is not pending")
	}
	if l.AppliedByUserID != nil && *l.AppliedByUserID == approvedBy {
		return nil, errors.New("cannot reject your own leave")
	}
	l.Status = models.LeaveStatusRejected
	l.RejectedReason = reason
	ab := approvedBy
	l.ApprovedByUserID = &ab
	now := time.Now()
	l.ApprovedAt = &now
	if err := s.repo.UpdateLeave(l); err != nil {
		return nil, err
	}
	return l, nil
}

func (s *service) GetHistory(doctorID string) ([]models.DoctorLeave, error) {
	return s.ListLeaves(doctorID, "", "", "")
}

func (s *service) doctorHasSchedule(doctorID uuid.UUID) (bool, error) {
	var count int64
	if err := s.db.Model(&models.DoctorSchedule{}).Where("doctor_id = ? AND is_active = ?", doctorID, true).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

func (s *service) schedulesFor(doctorID uuid.UUID, weekday int) ([]models.DoctorSchedule, error) {
	var rows []models.DoctorSchedule
	err := s.db.Where("doctor_id = ? AND weekday = ? AND is_active = ?", doctorID, weekday, true).Find(&rows).Error
	return rows, err
}

func (s *service) approvedLeaveOn(doctorID uuid.UUID, day time.Time) (*models.DoctorLeave, error) {
	dayStart := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, day.Location())
	var l models.DoctorLeave
	err := s.db.Where("doctor_id = ? AND status = ? AND from_date <= ? AND to_date >= ?", doctorID, models.LeaveStatusApproved, dayStart, dayStart).First(&l).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &l, nil
}

func (s *service) Availability(doctorID, from, to string) ([]AvailabilityEntry, error) {
	f, err := parseDate(from)
	if err != nil {
		return nil, err
	}
	tt, err := parseDate(to)
	if err != nil {
		return nil, err
	}
	var doctors []models.Doctor
	q := s.db.Preload("User").Where("is_active = ?", true)
	if doctorID != "" {
		id, err := uuid.Parse(doctorID)
		if err != nil {
			return nil, err
		}
		q = q.Where("id = ?", id)
	}
	if err := q.Find(&doctors).Error; err != nil {
		return nil, err
	}

	var entries []AvailabilityEntry
	for _, d := range doctors {
		hasSched, err := s.doctorHasSchedule(d.ID)
		if err != nil {
			return nil, err
		}
		for day := f; !day.After(tt); day = day.AddDate(0, 0, 1) {
			status := "Available"
			leaveType := ""
			lv, err := s.approvedLeaveOn(d.ID, day)
			if err != nil {
				return nil, err
			}
			if lv != nil {
				leaveType = lv.LeaveType
				switch lv.LeaveType {
				case models.LeaveTypeFirstHalf, models.LeaveTypeSecondHalf:
					status = "Half Day"
				default:
					status = "On Leave"
				}
			} else if hasSched {
				rows, err := s.schedulesFor(d.ID, int(day.Weekday()))
				if err != nil {
					return nil, err
				}
				if len(rows) == 0 {
					status = "Not Scheduled"
				} else {
					status = "Available"
				}
			} else {
				status = "Available"
			}
			entries = append(entries, AvailabilityEntry{
				DoctorID:   d.ID.String(),
				DoctorName: d.User.FullName,
				Date:       day.Format("2006-01-02"),
				Status:     status,
				LeaveType:  leaveType,
			})
		}
	}
	return entries, nil
}

func (s *service) AffectedAppointments(doctorID, from, to string) ([]AffectedAppointment, error) {
	docID, err := uuid.Parse(doctorID)
	if err != nil {
		return nil, err
	}
	f, err := parseDate(from)
	if err != nil {
		return nil, err
	}
	tt, err := parseDate(to)
	if err != nil {
		return nil, err
	}
	dayStart := time.Date(f.Year(), f.Month(), f.Day(), 0, 0, 0, 0, f.Location())
	dayEnd := time.Date(tt.Year(), tt.Month(), tt.Day(), 0, 0, 0, 0, tt.Location()).Add(24 * time.Hour)
	var appts []models.Appointment
	err = s.db.Preload("Patient").Preload("Doctor.User").
		Where("doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status = ?", docID, dayStart, dayEnd, models.AppointmentScheduled).
		Order("appointment_date asc, token_number asc").Find(&appts).Error
	if err != nil {
		return nil, err
	}
	var out []AffectedAppointment
	for _, a := range appts {
		pname := ""
		if a.Patient.ID != uuid.Nil {
			pname = a.Patient.FullName
		}
		out = append(out, AffectedAppointment{
			ID:              a.ID.String(),
			PatientID:       a.PatientID.String(),
			PatientName:     pname,
			DoctorID:        a.DoctorID.String(),
			AppointmentDate: a.AppointmentDate.Format("2006-01-02"),
			TimeSlot:        a.TimeSlot,
			TokenNumber:     a.TokenNumber,
			Status:          a.Status,
			Reason:          a.Reason,
		})
	}
	return out, nil
}

func (s *service) ReassignAppointment(id string, req ReassignAppointmentRequest) (*models.Appointment, error) {
	uid, err := uuid.Parse(id)
	if err != nil {
		return nil, err
	}
	var appt models.Appointment
	if err := s.db.First(&appt, "id = ?", uid).Error; err != nil {
		return nil, err
	}

	targetDoctor := appt.DoctorID
	if req.DoctorID != "" {
		did, err := uuid.Parse(req.DoctorID)
		if err != nil {
			return nil, err
		}
		targetDoctor = did
	}
	targetDate := appt.AppointmentDate
	if req.AppointmentDate != "" {
		d, err := parseDate(req.AppointmentDate)
		if err != nil {
			return nil, err
		}
		targetDate = d
	}
	targetSlot := appt.TimeSlot
	if req.TimeSlot != "" {
		targetSlot = req.TimeSlot
	}

	// Validate target doctor exists and is active.
	var doc models.Doctor
	if err := s.db.First(&doc, "id = ?", targetDoctor).Error; err != nil {
		return nil, errors.New("doctor not found")
	}
	if !doc.IsActive {
		return nil, errors.New("doctor is inactive")
	}

	// Approved leave check.
	lv, err := s.approvedLeaveOn(targetDoctor, targetDate)
	if err != nil {
		return nil, err
	}
	if lv != nil {
		switch lv.LeaveType {
		case models.LeaveTypeFullDay, models.LeaveTypeEmergency, models.LeaveTypeAdvance:
			return nil, errors.New("doctor is on approved leave for this date")
		case models.LeaveTypeFirstHalf:
			slotHour := 0
			if targetSlot != "" {
				fmt.Sscanf(targetSlot, "%d", &slotHour)
				if slotHour < 12 {
					return nil, errors.New("doctor is on approved leave for this date")
				}
			} else {
				return nil, errors.New("doctor is on approved leave for this date")
			}
		case models.LeaveTypeSecondHalf:
			slotHour := 0
			if targetSlot != "" {
				fmt.Sscanf(targetSlot, "%d", &slotHour)
				if slotHour >= 12 {
					return nil, errors.New("doctor is on approved leave for this date")
				}
			} else {
				return nil, errors.New("doctor is on approved leave for this date")
			}
		}
	}

	// Schedule check.
	var scheds []models.DoctorSchedule
	if err := s.db.Where("doctor_id = ? AND is_active = ?", targetDoctor, true).Find(&scheds).Error; err == nil && len(scheds) > 0 {
		dayScheds := make([]models.DoctorSchedule, 0)
		for _, sc := range scheds {
			if sc.Weekday == int(targetDate.Weekday()) {
				dayScheds = append(dayScheds, sc)
			}
		}
		if len(dayScheds) == 0 {
			return nil, errors.New("doctor is not scheduled for this date")
		}
		if targetSlot != "" {
			slotT, err := time.Parse("15:04", targetSlot)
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
					return nil, errors.New("doctor is not scheduled for this time")
				}
			}
		}
	}

	// Duplicate slot check (excluding this appointment).
	dayStart := time.Date(targetDate.Year(), targetDate.Month(), targetDate.Day(), 0, 0, 0, 0, targetDate.Location())
	dayEnd := dayStart.Add(24 * time.Hour)
	if targetSlot != "" {
		var cnt int64
		if err := s.db.Model(&models.Appointment{}).
			Where("id <> ? AND doctor_id = ? AND appointment_date >= ? AND appointment_date < ? AND status != ? AND LOWER(time_slot)=LOWER(?)",
				appt.ID, targetDoctor, dayStart, dayEnd, models.AppointmentCancelled, targetSlot).
			Count(&cnt).Error; err == nil && cnt > 0 {
			return nil, errors.New("slot already booked for target doctor")
		}
	}

	appt.DoctorID = targetDoctor
	appt.AppointmentDate = targetDate
	appt.TimeSlot = targetSlot
	if err := s.db.Save(&appt).Error; err != nil {
		return nil, err
	}
	return &appt, nil
}

var _ = fmt.Sprintf