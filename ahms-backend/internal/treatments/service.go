package treatments

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

type Service interface {
	CreatePlan(req CreatePlanRequest, actorUserID uuid.UUID) (*models.TreatmentPlan, error)
	UpdatePlan(id uuid.UUID, req UpdatePlanRequest, actorUserID uuid.UUID) (*models.TreatmentPlan, error)
	GetPlan(id uuid.UUID) (*models.TreatmentPlan, error)
	ListPlans(filter ListFilter) ([]models.TreatmentPlan, error)
	ListProgressNotes(search string) ([]ProgressNoteResponse, error)
	ApprovePlan(id, approverUserID uuid.UUID) (*models.TreatmentPlan, error)
	CancelPlan(id, actorUserID uuid.UUID, reason string) (*models.TreatmentPlan, error)
	CompletePlan(id uuid.UUID, req CompletePlanRequest, userID uuid.UUID) (*models.TreatmentPlan, error)

	StartSession(id uuid.UUID, req StartSessionRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error)
	CompleteSession(id uuid.UUID, req CompleteSessionRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error)
	NoShowSession(id uuid.UUID, req ReasonRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error)
	CancelSession(id uuid.UUID, req ReasonRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error)
	AddSessionNote(id uuid.UUID, req AddSessionNoteRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error)
	RescheduleSession(id uuid.UUID, req RescheduleSessionRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error)
	RequestReschedule(id uuid.UUID, req RequestRescheduleRequest, actorUserID uuid.UUID) (*models.TreatmentSessionRescheduleRequest, error)
	ReviewRescheduleRequest(requestID uuid.UUID, status, reviewNotes string, actorUserID uuid.UUID) error

	TodaySessions(therapistUserID *uuid.UUID) ([]models.TreatmentPlan, error)
	TherapistDashboard(actorUserID uuid.UUID, requestedTherapist *uuid.UUID, privileged bool) (*SessionDashboardResponse, error)
	ListProcedureTypes() ([]models.ProcedureType, error)
	ListTherapists(procedureTypeID *uuid.UUID) ([]TherapistResponse, error)
	ListRooms() ([]models.TreatmentRoom, error)
	ListHolidays(start, end time.Time) ([]models.TreatmentHoliday, error)

	PreviewReassignTherapist(planID, candidateID uuid.UUID) (*ReassignmentPreviewResponse, error)
	ReassignTherapist(planID uuid.UUID, req ReassignTherapistRequest, actorUserID uuid.UUID) (*models.TreatmentPlan, error)
	ReassignSessionTherapist(sessionID uuid.UUID, req ReassignSessionTherapistRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error)
}

type service struct {
	repo Repository
}

func NewService(repo Repository) Service { return &service{repo: repo} }

func (s *service) isPrivileged(actorUserID uuid.UUID) bool {
	role, err := s.repo.GetUserRoleName(actorUserID)
	if err != nil {
		return false
	}
	switch role {
	case models.RoleSuperAdmin, models.RoleHospitalAdmin, models.RolePanchakarmaDoctor, models.RoleDoctor, models.RoleNurse:
		return true
	}
	return false
}

func (s *service) canExecuteSession(session *models.TreatmentSession, actorUserID uuid.UUID) bool {
	if session.TherapistUserID == nil {
		return s.isPrivileged(actorUserID)
	}
	if *session.TherapistUserID == actorUserID {
		return true
	}
	return s.isPrivileged(actorUserID)
}

func parseUUID(s string) (uuid.UUID, error) { return uuid.Parse(s) }

func parseTimeHHMM(v string) (int, int, error) {
	if len(v) != 5 || v[2] != ':' {
		return 0, 0, fmt.Errorf("invalid time %q", v)
	}
	hh := (int(v[0]-'0')*10 + int(v[1]-'0'))
	mm := (int(v[3]-'0')*10 + int(v[4]-'0'))
	if hh < 0 || hh > 23 || mm < 0 || mm > 59 {
		return 0, 0, fmt.Errorf("invalid time %q", v)
	}
	return hh, mm, nil
}

func addMinutes(t time.Time, minutes int) time.Time {
	return t.Add(time.Duration(minutes) * time.Minute)
}

func hhmm(t time.Time) string { return t.Format("15:04") }

func (s *service) buildSessions(req CreatePlanRequest, planID uuid.UUID, startDate time.Time, therapistID *uuid.UUID, roomID *uuid.UUID, duration int) ([]models.TreatmentSession, time.Time, error) {
	var sessions []models.TreatmentSession
	var last time.Time
	switch req.Frequency {
	case models.FrequencyDaily, models.FrequencyAlternateDay, models.FrequencyWeekly:
		step := 1
		if req.Frequency == models.FrequencyAlternateDay {
			step = 2
		}
		if req.Frequency == models.FrequencyWeekly {
			step = 7
		}
		dates, err := s.buildDateScheduleWithRepo(startDate, req.PlannedSessions, step)
		if err != nil {
			return nil, time.Time{}, err
		}
		hh, mm, err := parseTimeHHMM(req.StartTime)
		if err != nil {
			return nil, time.Time{}, err
		}
		for i, date := range dates {
			start := time.Date(date.Year(), date.Month(), date.Day(), hh, mm, 0, 0, date.Location())
			end := addMinutes(start, duration)
			sessions = append(sessions, models.TreatmentSession{
				SessionNumber: i + 1, SessionDate: date, ScheduledStartTime: hhmm(start), ScheduledEndTime: hhmm(end),
				TherapistUserID: therapistID, RoomID: roomID, Status: models.SessionScheduled, Duration: duration,
				ScheduleKey: fmt.Sprintf("%s:initial:%d", planID, i+1),
			})
			last = date
		}
	case models.FrequencyCustom:
		if len(req.CustomSessions) != req.PlannedSessions {
			return nil, time.Time{}, fmt.Errorf("%w: custom schedule must contain %d sessions", ErrInsufficientSchedule, req.PlannedSessions)
		}
		type slot struct {
			date      time.Time
			start     string
			end       string
			therapist *uuid.UUID
			room      *uuid.UUID
		}
		slots := make([]slot, 0, len(req.CustomSessions))
		seen := map[string]bool{}
		for i, c := range req.CustomSessions {
			d, err := time.Parse("2006-01-02", c.Date)
			if err != nil {
				return nil, time.Time{}, fmt.Errorf("custom session %d: invalid date", i+1)
			}
			hh, mm, err := parseTimeHHMM(c.StartTime)
			if err != nil {
				return nil, time.Time{}, fmt.Errorf("custom session %d: invalid time", i+1)
			}
			start := time.Date(d.Year(), d.Month(), d.Day(), hh, mm, 0, 0, d.Location())
			end := addMinutes(start, duration)
			key := d.Format("2006-01-02") + " " + hhmm(start)
			if seen[key] {
				return nil, time.Time{}, fmt.Errorf("%w: duplicate custom session slot", ErrSchedulingConflict)
			}
			seen[key] = true
			holidays, err := s.repo.ListHolidays(d, d)
			if err != nil {
				return nil, time.Time{}, err
			}
			if len(holidays) > 0 {
				return nil, time.Time{}, fmt.Errorf("%w: %s is a hospital holiday", ErrSchedulingConflict, d.Format("2006-01-02"))
			}
			var therapistPtr *uuid.UUID
			if c.TherapistUserID != "" {
				id, err := parseUUID(c.TherapistUserID)
				if err != nil {
					return nil, time.Time{}, err
				}
				therapistPtr = &id
			} else {
				therapistPtr = therapistID
			}
			var roomPtr *uuid.UUID
			if c.RoomID != "" {
				id, err := parseUUID(c.RoomID)
				if err != nil {
					return nil, time.Time{}, err
				}
				roomPtr = &id
			} else {
				roomPtr = roomID
			}
			slots = append(slots, slot{date: d, start: hhmm(start), end: hhmm(end), therapist: therapistPtr, room: roomPtr})
		}
		sort.Slice(slots, func(i, j int) bool {
			if !slots[i].date.Equal(slots[j].date) {
				return slots[i].date.Before(slots[j].date)
			}
			return slots[i].start < slots[j].start
		})
		for i, sl := range slots {
			sessions = append(sessions, models.TreatmentSession{
				SessionNumber: i + 1, SessionDate: sl.date, ScheduledStartTime: sl.start, ScheduledEndTime: sl.end,
				TherapistUserID: sl.therapist, RoomID: sl.room, Status: models.SessionScheduled, Duration: duration,
				ScheduleKey: fmt.Sprintf("%s:initial:%d", planID, i+1),
			})
			last = sl.date
		}
	default:
		return nil, time.Time{}, fmt.Errorf("%w: unsupported frequency", ErrInsufficientSchedule)
	}
	if len(sessions) == 0 {
		return nil, time.Time{}, ErrInsufficientSchedule
	}
	if last.IsZero() {
		last = startDate
	}
	return sessions, last, nil
}

func (s *service) buildDateScheduleWithRepo(startDate time.Time, count, step int) ([]time.Time, error) {
	dates := make([]time.Time, 0, count)
	cursor := startDate
	guard := 0
	for len(dates) < count {
		if guard > 366*3 {
			return nil, fmt.Errorf("%w: could not find enough non-holiday dates", ErrInsufficientSchedule)
		}
		guard++
		holidays, err := s.repo.ListHolidays(cursor, cursor)
		if err != nil {
			return nil, err
		}
		if len(holidays) == 0 {
			dates = append(dates, cursor)
		}
		cursor = cursor.AddDate(0, 0, step)
	}
	return dates, nil
}

func (s *service) CreatePlan(req CreatePlanRequest, actorUserID uuid.UUID) (*models.TreatmentPlan, error) {
	patientID, err := parseUUID(req.PatientID)
	if err != nil {
		return nil, err
	}
	procedureTypeID, err := parseUUID(req.ProcedureTypeID)
	if err != nil {
		return nil, err
	}
	startDate, err := time.Parse("2006-01-02", req.StartDate)
	if err != nil {
		return nil, err
	}
	if _, _, err := parseTimeHHMM(req.StartTime); err != nil {
		return nil, err
	}
	if req.SessionDuration <= 0 {
		return nil, fmt.Errorf("%w: session duration is required", ErrInsufficientSchedule)
	}
	if req.PlannedSessions <= 0 {
		return nil, fmt.Errorf("%w: planned sessions are required", ErrInsufficientSchedule)
	}

	patientOK, err := s.repo.PatientExists(patientID)
	if err != nil {
		return nil, err
	}
	if !patientOK {
		return nil, ErrNotFound
	}
	procedure, err := s.repo.FindProcedureType(procedureTypeID)
	if err != nil {
		return nil, err
	}
	doctor, err := s.repo.FindDoctorByUserID(actorUserID)
	if err != nil {
		return nil, err
	}

	var therapistID *uuid.UUID
	if req.AssignedTherapistUserID != "" {
		tid, err := parseUUID(req.AssignedTherapistUserID)
		if err != nil {
			return nil, err
		}
		ok, err := s.repo.TherapistExists(tid)
		if err != nil {
			return nil, err
		}
		if !ok {
			return nil, ErrNotFound
		}
		eligible, reason, err := s.repo.TherapistEligibility(tid, procedureTypeID)
		if err != nil {
			return nil, err
		}
		if !eligible {
			return nil, fmt.Errorf("%w: %s", ErrIneligibleTherapist, reason)
		}
		therapistID = &tid
	}
	var roomID *uuid.UUID
	if req.DefaultRoomID != "" {
		rid, err := parseUUID(req.DefaultRoomID)
		if err != nil {
			return nil, err
		}
		ok, err := s.repo.RoomExists(rid)
		if err != nil {
			return nil, err
		}
		if !ok {
			return nil, ErrNotFound
		}
		roomID = &rid
	}
	if procedure.RequiresRoom && roomID == nil {
		return nil, fmt.Errorf("%w: this therapy requires a treatment room", ErrInsufficientSchedule)
	}

	var endDate *time.Time
	if req.EndDate != "" {
		d, err := time.Parse("2006-01-02", req.EndDate)
		if err != nil {
			return nil, err
		}
		endDate = &d
	}

	planID := uuid.New()
	sessions, derivedEnd, err := s.buildSessions(req, planID, startDate, therapistID, roomID, req.SessionDuration)
	if err != nil {
		return nil, err
	}
	if endDate == nil {
		endDate = &derivedEnd
	}

	no, err := s.repo.NextPlanNumber(time.Now().Year())
	if err != nil {
		return nil, err
	}

	var encounterID *uuid.UUID
	if req.EncounterID != "" {
		eid, err := parseUUID(req.EncounterID)
		if err != nil {
			return nil, err
		}
		exists, err := s.repo.EncounterExists(eid)
		if err != nil {
			return nil, err
		}
		if !exists {
			return nil, ErrNotFound
		}
		encounterID = &eid
	}

	plan := &models.TreatmentPlan{
		BaseModel:               models.BaseModel{ID: planID},
		PlanNo:                  no,
		PatientID:               patientID,
		EncounterID:             encounterID,
		ProcedureTypeID:         procedureTypeID,
		DoctorID:                doctor.ID,
		Indication:              req.Indication,
		DoctorInstructions:      req.DoctorInstructions,
		Contraindications:       req.Contraindications,
		PlannedSessions:         req.PlannedSessions,
		SessionDuration:         req.SessionDuration,
		Frequency:               req.Frequency,
		StartTime:               req.StartTime,
		StartDate:               startDate,
		EndDate:                 endDate,
		AssignedTherapistUserID: therapistID,
		DefaultRoomID:           roomID,
		Status:                  models.TreatmentPlanned,
		Notes:                   req.Notes,
	}
	if err := s.repo.CreatePlanWithSessions(plan, sessions); err != nil {
		return nil, err
	}
	return s.repo.FindPlanByID(plan.ID)
}

func (s *service) UpdatePlan(id uuid.UUID, req UpdatePlanRequest, actorUserID uuid.UUID) (*models.TreatmentPlan, error) {
	plan, err := s.repo.FindPlanByID(id)
	if err != nil {
		return nil, err
	}
	if plan.Status != models.TreatmentPlanned {
		return nil, ErrInvalidState
	}
	if strings.TrimSpace(req.ChangeReason) == "" {
		return nil, fmt.Errorf("%w: change reason is required", ErrInvalidState)
	}
	if req.Indication != nil {
		plan.Indication = *req.Indication
	}
	if req.DoctorInstructions != nil {
		plan.DoctorInstructions = *req.DoctorInstructions
	}
	if req.Contraindications != nil {
		plan.Contraindications = *req.Contraindications
	}
	if req.Notes != nil {
		plan.Notes = *req.Notes
	}
	if err := s.repo.UpdatePlan(plan); err != nil {
		return nil, err
	}
	return s.repo.FindPlanByID(plan.ID)
}

func (s *service) GetPlan(id uuid.UUID) (*models.TreatmentPlan, error) {
	return s.repo.FindPlanByID(id)
}

func (s *service) ListPlans(filter ListFilter) ([]models.TreatmentPlan, error) {
	return s.repo.ListPlans(filter)
}

// ListProgressNotes flattens the sessions that carry clinical notes (before /
// after condition, observations, complications or free-text notes) into one
// searchable stream for the physiotherapy "Progress Notes" page.
func (s *service) ListProgressNotes(search string) ([]ProgressNoteResponse, error) {
	plans, err := s.repo.ListPlans(ListFilter{Search: search})
	if err != nil {
		return nil, err
	}
	out := []ProgressNoteResponse{}
	for i := range plans {
		p := &plans[i]
		for j := range p.Sessions {
			sess := &p.Sessions[j]
			filled := strings.TrimSpace(sess.Notes) != "" ||
				strings.TrimSpace(sess.BeforeCondition) != "" ||
				strings.TrimSpace(sess.AfterCondition) != "" ||
				strings.TrimSpace(sess.Observations) != "" ||
				strings.TrimSpace(sess.Complications) != ""
			if !filled {
				continue
			}
			out = append(out, toProgressNote(p, sess))
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].SessionDate == out[j].SessionDate {
			return out[i].CompletedAt > out[j].CompletedAt
		}
		return out[i].SessionDate > out[j].SessionDate
	})
	if len(out) > 200 {
		out = out[:200]
	}
	return out, nil
}

func (s *service) ApprovePlan(id, approverUserID uuid.UUID) (*models.TreatmentPlan, error) {
	plan, err := s.repo.FindPlanByID(id)
	if err != nil {
		return nil, err
	}
	if plan.Status != models.TreatmentPlanned {
		return nil, ErrInvalidState
	}
	now := time.Now()
	plan.Status = models.TreatmentApproved
	plan.ApprovedByUserID = &approverUserID
	plan.ApprovedAt = &now
	if err := s.repo.UpdatePlan(plan); err != nil {
		return nil, err
	}
	return s.repo.FindPlanByID(plan.ID)
}

func (s *service) CancelPlan(id, actorUserID uuid.UUID, reason string) (*models.TreatmentPlan, error) {
	if strings.TrimSpace(reason) == "" {
		reason = "Cancelled by authorized staff"
	}
	if err := s.repo.CancelPlanTx(id, actorUserID, reason); err != nil {
		return nil, err
	}
	return s.repo.FindPlanByID(id)
}

func (s *service) CompletePlan(id uuid.UUID, req CompletePlanRequest, userID uuid.UUID) (*models.TreatmentPlan, error) {
	plan, err := s.repo.FindPlanByID(id)
	if err != nil {
		return nil, err
	}
	if plan.Status != models.TreatmentApproved && plan.Status != models.TreatmentInProgress {
		return nil, ErrInvalidState
	}
	done, err := s.repo.CountCompletedSessions(plan.ID)
	if err != nil {
		return nil, err
	}
	if done < plan.PlannedSessions {
		return nil, ErrInvalidState
	}
	now := time.Now()
	plan.Status = models.TreatmentCompleted
	plan.FinalAssessment = req.FinalAssessment
	plan.CompletedByUserID = &userID
	plan.CompletedAt = &now
	if err := s.repo.UpdatePlan(plan); err != nil {
		return nil, err
	}
	return s.repo.FindPlanByID(plan.ID)
}

func (s *service) StartSession(id uuid.UUID, req StartSessionRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error) {
	session, err := s.repo.FindSessionByID(id)
	if err != nil {
		return nil, err
	}
	if !s.canExecuteSession(session, actorUserID) {
		return nil, ErrUnauthorizedSession
	}
	if session.Status != models.SessionScheduled && session.Status != models.SessionConfirmed {
		return nil, ErrInvalidState
	}
	now := time.Now()
	session.Status = models.SessionInProgress
	session.BeforeCondition = req.BeforeCondition
	session.Notes = req.Notes
	session.StartedAt = &now
	session.StatusUpdatedByUserID = &actorUserID
	if err := s.repo.SaveSessionTransition(session, []string{models.SessionScheduled, models.SessionConfirmed}, models.TreatmentApproved, models.TreatmentInProgress); err != nil {
		return nil, err
	}
	return s.repo.FindSessionByID(session.ID)
}

func (s *service) CompleteSession(id uuid.UUID, req CompleteSessionRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error) {
	session, err := s.repo.FindSessionByID(id)
	if err != nil {
		return nil, err
	}
	if !s.canExecuteSession(session, actorUserID) {
		return nil, ErrUnauthorizedSession
	}
	if session.Status != models.SessionInProgress {
		return nil, ErrInvalidState
	}
	now := time.Now()
	session.Status = models.SessionCompleted
	session.AfterCondition = req.AfterCondition
	session.Complications = req.Complications
	session.Observations = req.Observations
	if req.Duration > 0 {
		session.Duration = req.Duration
	}
	if req.MaterialsUsed != "" {
		session.MaterialsUsed = req.MaterialsUsed
	}
	if req.Notes != "" {
		session.Notes = req.Notes
	}
	session.CompletedAt = &now
	session.StatusUpdatedByUserID = &actorUserID
	if err := s.repo.SaveSessionTransition(session, []string{models.SessionInProgress}, "", ""); err != nil {
		return nil, err
	}
	return s.repo.FindSessionByID(session.ID)
}

func (s *service) NoShowSession(id uuid.UUID, req ReasonRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error) {
	session, err := s.repo.FindSessionByID(id)
	if err != nil {
		return nil, err
	}
	if !s.canExecuteSession(session, actorUserID) && !s.isPrivileged(actorUserID) {
		return nil, ErrUnauthorizedSession
	}
	if session.Status != models.SessionScheduled && session.Status != models.SessionConfirmed {
		return nil, ErrInvalidState
	}
	session.Status = models.SessionNoShow
	session.StatusReason = req.Reason
	session.StatusUpdatedByUserID = &actorUserID
	if err := s.repo.SaveSessionTransition(session, []string{models.SessionScheduled, models.SessionConfirmed}, "", ""); err != nil {
		return nil, err
	}
	return s.repo.FindSessionByID(session.ID)
}

func (s *service) CancelSession(id uuid.UUID, req ReasonRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error) {
	session, err := s.repo.FindSessionByID(id)
	if err != nil {
		return nil, err
	}
	if !s.canExecuteSession(session, actorUserID) && !s.isPrivileged(actorUserID) {
		return nil, ErrUnauthorizedSession
	}
	if session.Status != models.SessionScheduled && session.Status != models.SessionConfirmed && session.Status != models.SessionInProgress {
		return nil, ErrInvalidState
	}
	session.Status = models.SessionCancelled
	session.StatusReason = req.Reason
	session.StatusUpdatedByUserID = &actorUserID
	if err := s.repo.SaveSessionTransition(session, []string{models.SessionScheduled, models.SessionConfirmed, models.SessionInProgress}, "", ""); err != nil {
		return nil, err
	}
	return s.repo.FindSessionByID(session.ID)
}

func (s *service) AddSessionNote(id uuid.UUID, req AddSessionNoteRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error) {
	session, err := s.repo.FindSessionByID(id)
	if err != nil {
		return nil, err
	}
	if !s.canExecuteSession(session, actorUserID) && !s.isPrivileged(actorUserID) {
		return nil, ErrUnauthorizedSession
	}
	return s.repo.AppendSessionNote(id, req.Notes)
}

func (s *service) RescheduleSession(id uuid.UUID, req RescheduleSessionRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error) {
	session, err := s.repo.FindSessionByID(id)
	if err != nil {
		return nil, err
	}
	if !s.canExecuteSession(session, actorUserID) && !s.isPrivileged(actorUserID) {
		return nil, ErrUnauthorizedSession
	}
	date, err := time.Parse("2006-01-02", req.Date)
	if err != nil {
		return nil, err
	}
	if _, _, err := parseTimeHHMM(req.StartTime); err != nil {
		return nil, err
	}
	duration := session.Duration
	if duration <= 0 && session.Plan.SessionDuration > 0 {
		duration = session.Plan.SessionDuration
	}
	if duration <= 0 {
		duration = 30
	}
	hh, mm, _ := parseTimeHHMM(req.StartTime)
	startTime := time.Date(date.Year(), date.Month(), date.Day(), hh, mm, 0, 0, date.Location())
	endTime := addMinutes(startTime, duration)

	therapistID := session.TherapistUserID
	if req.TherapistUserID != "" {
		tid, err := parseUUID(req.TherapistUserID)
		if err != nil {
			return nil, err
		}
		ok, err := s.repo.TherapistExists(tid)
		if err != nil {
			return nil, err
		}
		if !ok {
			return nil, ErrNotFound
		}
		eligible, reason, err := s.repo.TherapistEligibility(tid, session.Plan.ProcedureTypeID)
		if err != nil {
			return nil, err
		}
		if !eligible {
			return nil, fmt.Errorf("%w: %s", ErrIneligibleTherapist, reason)
		}
		therapistID = &tid
	}
	var roomID *uuid.UUID
	if req.RoomID != "" {
		rid, err := parseUUID(req.RoomID)
		if err != nil {
			return nil, err
		}
		ok, err := s.repo.RoomExists(rid)
		if err != nil {
			return nil, err
		}
		if !ok {
			return nil, ErrNotFound
		}
		roomID = &rid
	} else {
		roomID = session.RoomID
	}

	replacement := &models.TreatmentSession{
		SessionDate:         date,
		ScheduledStartTime:  hhmm(startTime),
		ScheduledEndTime:    hhmm(endTime),
		TherapistUserID:     therapistID,
		RoomID:              roomID,
		Status:              models.SessionScheduled,
		Duration:            duration,
		TherapistOverridden: session.TherapistOverridden,
	}
	var requestID *uuid.UUID
	if req.RequestID != "" {
		rid, err := parseUUID(req.RequestID)
		if err != nil {
			return nil, err
		}
		requestID = &rid
	}
	if err := s.repo.RescheduleSessionTx(id, replacement, actorUserID, req.Reason, requestID); err != nil {
		return nil, err
	}
	return s.repo.FindSessionByID(replacement.ID)
}

func (s *service) RequestReschedule(id uuid.UUID, req RequestRescheduleRequest, actorUserID uuid.UUID) (*models.TreatmentSessionRescheduleRequest, error) {
	session, err := s.repo.FindSessionByID(id)
	if err != nil {
		return nil, err
	}
	if !s.canExecuteSession(session, actorUserID) {
		return nil, ErrUnauthorizedSession
	}
	if session.Status != models.SessionScheduled && session.Status != models.SessionConfirmed {
		return nil, ErrInvalidState
	}
	var preferred *time.Time
	if req.PreferredDate != "" {
		d, err := time.Parse("2006-01-02", req.PreferredDate)
		if err != nil {
			return nil, err
		}
		preferred = &d
	}
	request := &models.TreatmentSessionRescheduleRequest{
		SessionID:          id,
		RequestedByUserID:  actorUserID,
		Reason:             req.Reason,
		PreferredDate:      preferred,
		PreferredStartTime: req.PreferredStartTime,
		Status:             models.RescheduleRequestPending,
	}
	if err := s.repo.CreateRescheduleRequest(request); err != nil {
		return nil, err
	}
	return request, nil
}

func (s *service) ReviewRescheduleRequest(requestID uuid.UUID, status, reviewNotes string, actorUserID uuid.UUID) error {
	if !s.isPrivileged(actorUserID) {
		return ErrUnauthorizedSession
	}
	if status != models.RescheduleRequestApproved && status != models.RescheduleRequestRejected {
		return ErrInvalidState
	}
	now := time.Now()
	return s.repo.UpdateRescheduleRequest(requestID, status, reviewNotes, actorUserID, now)
}

func (s *service) TodaySessions(therapistUserID *uuid.UUID) ([]models.TreatmentPlan, error) {
	return s.repo.TodaySessions(therapistUserID)
}

func (s *service) TherapistDashboard(actorUserID uuid.UUID, requestedTherapist *uuid.UUID, privileged bool) (*SessionDashboardResponse, error) {
	var filter *uuid.UUID
	if privileged && requestedTherapist != nil {
		filter = requestedTherapist
	} else if !privileged {
		filter = &actorUserID
	}
	sessions, requested, err := s.repo.ListDashboardSessions(filter)
	if err != nil {
		return nil, err
	}
	resp := &SessionDashboardResponse{
		Today:     []DashboardSessionResponse{},
		Upcoming:  []DashboardSessionResponse{},
		Completed: []DashboardSessionResponse{},
		Cancelled: []DashboardSessionResponse{},
		Missed:    []DashboardSessionResponse{},
	}
	today := time.Now().Format("2006-01-02")
	nowHHMM := time.Now().Format("15:04")
	for i := range sessions {
		sess := &sessions[i]
		item := toDashboardSession(sess, requested[sess.ID])
		switch sess.Status {
		case models.SessionCompleted:
			resp.Completed = append(resp.Completed, item)
		case models.SessionCancelled:
			resp.Cancelled = append(resp.Cancelled, item)
		case models.SessionNoShow:
			resp.Missed = append(resp.Missed, item)
		case models.SessionRescheduled:
		default:
			day := sess.SessionDate.Format("2006-01-02")
			overdue := day < today || (day == today && sess.ScheduledStartTime != "" && sess.ScheduledStartTime < nowHHMM)
			if overdue {
				resp.Missed = append(resp.Missed, item)
			} else if day == today {
				resp.Today = append(resp.Today, item)
			} else {
				resp.Upcoming = append(resp.Upcoming, item)
			}
		}
	}
	return resp, nil
}

func (s *service) ListProcedureTypes() ([]models.ProcedureType, error) {
	return s.repo.ListProcedureTypes()
}

func (s *service) ListTherapists(procedureTypeID *uuid.UUID) ([]TherapistResponse, error) {
	users, err := s.repo.ListTherapists()
	if err != nil {
		return nil, err
	}
	resp := make([]TherapistResponse, 0, len(users))
	for i := range users {
		u := &users[i]
		item := TherapistResponse{ID: u.ID.String(), FullName: u.FullName, Qualification: u.Qualification, Designation: u.Designation, Eligible: true}
		if procedureTypeID != nil {
			ok, reason, err := s.repo.TherapistEligibility(u.ID, *procedureTypeID)
			if err != nil {
				return nil, err
			}
			item.Eligible = ok
			item.Reason = reason
		}
		resp = append(resp, item)
	}
	return resp, nil
}

func (s *service) ListRooms() ([]models.TreatmentRoom, error) { return s.repo.ListRooms() }

func (s *service) ListHolidays(start, end time.Time) ([]models.TreatmentHoliday, error) {
	return s.repo.ListHolidays(start, end)
}

func (s *service) PreviewReassignTherapist(planID, candidateID uuid.UUID) (*ReassignmentPreviewResponse, error) {
	plan, err := s.repo.FindPlanByID(planID)
	if err != nil {
		return nil, err
	}
	ok, reason, err := s.repo.TherapistEligibility(candidateID, plan.ProcedureTypeID)
	if err != nil {
		return nil, err
	}
	var currentID *uuid.UUID
	if plan.AssignedTherapistUserID != nil {
		currentID = plan.AssignedTherapistUserID
	}
	var currentName string
	if plan.AssignedTherapistUser != nil {
		currentName = plan.AssignedTherapistUser.FullName
	}
	eligibleIDs := []uuid.UUID{}
	for i := range plan.Sessions {
		sess := &plan.Sessions[i]
		if sess.Status == models.SessionScheduled && !sess.TherapistOverridden && optionalUUIDEqual(sess.TherapistUserID, currentID) && isFutureScheduled(sess, time.Now()) {
			eligibleIDs = append(eligibleIDs, sess.ID)
		}
	}
	schedule := make([]ReassignmentSlotPreview, 0, len(eligibleIDs))
	availableCount := 0
	for _, sid := range eligibleIDs {
		sess, err := s.repo.FindSessionByID(sid)
		if err != nil {
			return nil, err
		}
		candidate := *sess
		candidate.TherapistUserID = &candidateID
		err = s.repo.CheckSessionAvailability(&candidate, &sess.ID)
		slot := ReassignmentSlotPreview{SessionID: sess.ID.String(), Date: sess.SessionDate.Format("2006-01-02"), StartTime: sess.ScheduledStartTime, EndTime: sess.ScheduledEndTime, Available: err == nil}
		if err != nil {
			slot.Reason = err.Error()
		} else {
			availableCount++
		}
		schedule = append(schedule, slot)
	}
	currentIDString := ""
	if currentID != nil {
		currentIDString = currentID.String()
	}
	return &ReassignmentPreviewResponse{
		PatientName:             plan.Patient.FullName,
		PlanID:                  plan.ID.String(),
		PlanNo:                  plan.PlanNo,
		Treatment:               plan.ProcedureType.Name,
		CurrentTherapistID:      currentIDString,
		CurrentTherapistName:    currentName,
		EligiblePendingSessions: len(eligibleIDs),
		CandidateEligible:       ok,
		CandidateReason:         reason,
		AvailableSessions:       availableCount,
		Schedule:                schedule,
	}, nil
}

func (s *service) ReassignTherapist(planID uuid.UUID, req ReassignTherapistRequest, actorUserID uuid.UUID) (*models.TreatmentPlan, error) {
	plan, err := s.repo.FindPlanByID(planID)
	if err != nil {
		return nil, err
	}
	if plan.Status == models.TreatmentCompleted || plan.Status == models.TreatmentCancelled {
		return nil, ErrInvalidState
	}
	candidateID, err := parseUUID(req.TherapistUserID)
	if err != nil {
		return nil, err
	}
	ok, reason, err := s.repo.TherapistEligibility(candidateID, plan.ProcedureTypeID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, fmt.Errorf("%w: %s", ErrIneligibleTherapist, reason)
	}
	var currentID *uuid.UUID
	if plan.AssignedTherapistUserID != nil {
		currentID = plan.AssignedTherapistUserID
	}
	eligibleIDs := []uuid.UUID{}
	for i := range plan.Sessions {
		sess := &plan.Sessions[i]
		if sess.Status == models.SessionScheduled && !sess.TherapistOverridden && optionalUUIDEqual(sess.TherapistUserID, currentID) && isFutureScheduled(sess, time.Now()) {
			eligibleIDs = append(eligibleIDs, sess.ID)
		}
	}
	for _, sid := range eligibleIDs {
		sess, err := s.repo.FindSessionByID(sid)
		if err != nil {
			return nil, err
		}
		candidate := *sess
		candidate.TherapistUserID = &candidateID
		if err := s.repo.CheckSessionAvailability(&candidate, &sess.ID); err != nil {
			return nil, err
		}
	}
	_, err = s.repo.ReassignPlanTherapistTx(planID, currentID, &candidateID, actorUserID, req.Reason, eligibleIDs)
	if err != nil {
		return nil, err
	}
	return s.repo.FindPlanByID(planID)
}

func (s *service) ReassignSessionTherapist(sessionID uuid.UUID, req ReassignSessionTherapistRequest, actorUserID uuid.UUID) (*models.TreatmentSession, error) {
	session, err := s.repo.FindSessionByID(sessionID)
	if err != nil {
		return nil, err
	}
	if session.Status != models.SessionScheduled && session.Status != models.SessionConfirmed {
		return nil, ErrInvalidState
	}
	if !isFutureScheduled(session, time.Now()) {
		return nil, ErrInvalidState
	}
	candidateID, err := parseUUID(req.TherapistUserID)
	if err != nil {
		return nil, err
	}
	ok, reason, err := s.repo.TherapistEligibility(candidateID, session.Plan.ProcedureTypeID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, fmt.Errorf("%w: %s", ErrIneligibleTherapist, reason)
	}
	candidate := *session
	candidate.TherapistUserID = &candidateID
	if err := s.repo.CheckSessionAvailability(&candidate, &session.ID); err != nil {
		return nil, err
	}
	if err := s.repo.ReassignSessionTherapistTx(sessionID, candidateID, actorUserID, req.Reason); err != nil {
		return nil, err
	}
	return s.repo.FindSessionByID(sessionID)
}
