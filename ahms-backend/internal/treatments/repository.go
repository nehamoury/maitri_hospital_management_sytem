package treatments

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

var (
	ErrNotFound             = errors.New("record not found")
	ErrInvalidState         = errors.New("invalid state transition")
	ErrSchedulingConflict   = errors.New("scheduling conflict")
	ErrIneligibleTherapist  = errors.New("therapist is not eligible for this therapy")
	ErrInsufficientSchedule = errors.New("insufficient scheduling information")
	ErrUnauthorizedSession  = errors.New("not authorized for this session")
)

type ListFilter struct {
	Status    string
	PatientID string
	Search    string
}

type Repository interface {
	CreatePlanWithSessions(plan *models.TreatmentPlan, sessions []models.TreatmentSession) error
	FindPlanByID(id uuid.UUID) (*models.TreatmentPlan, error)
	ListPlans(filter ListFilter) ([]models.TreatmentPlan, error)
	UpdatePlan(plan *models.TreatmentPlan) error
	CancelPlanTx(planID, actorID uuid.UUID, reason string) error
	NextPlanNumber(year int) (string, error)

	FindSessionByID(id uuid.UUID) (*models.TreatmentSession, error)
	SaveSessionTransition(session *models.TreatmentSession, expectedStatuses []string, planFromStatus, planToStatus string) error
	AppendSessionNote(sessionID uuid.UUID, note string) (*models.TreatmentSession, error)
	ListDashboardSessions(therapistUserID *uuid.UUID) ([]models.TreatmentSession, map[uuid.UUID]bool, error)
	CountCompletedSessions(planID uuid.UUID) (int, error)
	TodaySessions(therapistUserID *uuid.UUID) ([]models.TreatmentPlan, error)
	GetUserRoleName(userID uuid.UUID) (string, error)
	UpdateRescheduleRequest(requestID uuid.UUID, status, reviewNotes string, reviewerID uuid.UUID, now time.Time) error

	PatientExists(id uuid.UUID) (bool, error)
	EncounterExists(id uuid.UUID) (bool, error)
	FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error)
	FindProcedureType(id uuid.UUID) (*models.ProcedureType, error)
	TherapistExists(userID uuid.UUID) (bool, error)
	TherapistEligibility(userID, procedureTypeID uuid.UUID) (bool, string, error)
	RoomExists(id uuid.UUID) (bool, error)
	ListHolidays(start, end time.Time) ([]models.TreatmentHoliday, error)
	ListProcedureTypes() ([]models.ProcedureType, error)
	ListTherapists() ([]models.User, error)
	ListRooms() ([]models.TreatmentRoom, error)

	CheckSessionAvailability(session *models.TreatmentSession, excludeSessionID *uuid.UUID) error
	ReassignPlanTherapistTx(planID uuid.UUID, oldTherapistID, therapistID *uuid.UUID, actorID uuid.UUID, reason string, eligibleSessionIDs []uuid.UUID) (int, error)
	ReassignSessionTherapistTx(sessionID, therapistID, actorID uuid.UUID, reason string) error
	RescheduleSessionTx(originalID uuid.UUID, replacement *models.TreatmentSession, actorID uuid.UUID, reason string, requestID *uuid.UUID) error
	CreateRescheduleRequest(request *models.TreatmentSessionRescheduleRequest) error
}

type repository struct{ db *gorm.DB }

func NewRepository(db *gorm.DB) Repository { return &repository{db: db} }

func (r *repository) CreatePlanWithSessions(plan *models.TreatmentPlan, sessions []models.TreatmentSession) error {
	if plan.ID == uuid.Nil {
		plan.ID = uuid.New()
	}
	return r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Create(plan).Error; err != nil {
			return err
		}
		for i := range sessions {
			sessions[i].PlanID = plan.ID
			if sessions[i].ScheduleKey == "" {
				sessions[i].ScheduleKey = fmt.Sprintf("%s:initial:%d", plan.ID, sessions[i].SessionNumber)
			}
			if err := r.checkSessionAvailability(tx, &sessions[i], nil, true); err != nil {
				return fmt.Errorf("session %d: %w", sessions[i].SessionNumber, err)
			}
			if err := tx.Omit(clause.Associations).Create(&sessions[i]).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func planPreloads(db *gorm.DB) *gorm.DB {
	return db.Preload("Patient").
		Preload("ProcedureType").
		Preload("Doctor", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("Doctor.User", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("AssignedTherapistUser", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("DefaultRoom").
		Preload("ApprovedByUser", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("CompletedByUser", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("Sessions", func(q *gorm.DB) *gorm.DB {
			return q.Order("session_date asc, scheduled_start_time asc, created_at asc")
		}).
		Preload("Sessions.TherapistUser", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("Sessions.Room").
		Preload("TherapistReassignments", func(q *gorm.DB) *gorm.DB { return q.Order("created_at desc") }).
		Preload("TherapistReassignments.FromTherapist", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("TherapistReassignments.ToTherapist", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("TherapistReassignments.ChangedByUser", func(q *gorm.DB) *gorm.DB { return q.Unscoped() })
}

func (r *repository) FindPlanByID(id uuid.UUID) (*models.TreatmentPlan, error) {
	var plan models.TreatmentPlan
	err := planPreloads(r.db).First(&plan, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &plan, err
}

func (r *repository) ListPlans(filter ListFilter) ([]models.TreatmentPlan, error) {
	var list []models.TreatmentPlan
	q := r.db.Model(&models.TreatmentPlan{}).
		Preload("Patient").Preload("ProcedureType").Preload("Doctor.User").
		Preload("AssignedTherapistUser").Preload("Sessions")
	if filter.Status != "" {
		q = q.Where("status = ?", filter.Status)
	}
	if filter.PatientID != "" {
		q = q.Where("patient_id = ?", filter.PatientID)
	}
	if filter.Search != "" {
		like := "%" + filter.Search + "%"
		q = q.Where("EXISTS (SELECT 1 FROM patients p WHERE p.id = treatment_plans.patient_id AND (p.full_name ILIKE ? OR p.uh_id ILIKE ?))", like, like)
	}
	if err := q.Order("created_at DESC").Limit(100).Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) UpdatePlan(plan *models.TreatmentPlan) error {
	return r.db.Omit(clause.Associations).Save(plan).Error
}

func (r *repository) CancelPlanTx(planID, actorID uuid.UUID, reason string) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var plan models.TreatmentPlan
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&plan, "id = ?", planID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if plan.Status == models.TreatmentCompleted || plan.Status == models.TreatmentCancelled {
			return ErrInvalidState
		}
		var active int64
		if err := tx.Model(&models.TreatmentSession{}).Where("plan_id = ? AND status = ?", planID, models.SessionInProgress).Count(&active).Error; err != nil {
			return err
		}
		if active > 0 {
			return fmt.Errorf("%w: an in-progress session must be completed or corrected first", ErrInvalidState)
		}
		if err := tx.Model(&models.TreatmentPlan{}).Where("id = ?", planID).Update("status", models.TreatmentCancelled).Error; err != nil {
			return err
		}
		return tx.Model(&models.TreatmentSession{}).
			Where("plan_id = ? AND status IN ?", planID, []string{models.SessionScheduled, models.SessionConfirmed}).
			Updates(map[string]interface{}{"status": models.SessionCancelled, "status_reason": reason, "status_updated_by_user_id": actorID}).Error
	})
}

func (r *repository) NextPlanNumber(year int) (string, error) {
	var no string
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var counter models.TreatmentPlanCounter
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).FirstOrCreate(&counter, models.TreatmentPlanCounter{Year: year}).Error; err != nil {
			return err
		}
		counter.LastNumber++
		if err := tx.Save(&counter).Error; err != nil {
			return err
		}
		no = fmt.Sprintf("PKR-%d-%06d", year, counter.LastNumber)
		return nil
	})
	return no, err
}

func sessionPreloads(db *gorm.DB) *gorm.DB {
	return db.Preload("Plan.Patient").Preload("Plan.ProcedureType").
		Preload("Plan.Doctor", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("Plan.Doctor.User", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).
		Preload("TherapistUser", func(q *gorm.DB) *gorm.DB { return q.Unscoped() }).Preload("Room")
}

func (r *repository) FindSessionByID(id uuid.UUID) (*models.TreatmentSession, error) {
	var session models.TreatmentSession
	err := sessionPreloads(r.db).First(&session, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &session, err
}

func containsStatus(statuses []string, value string) bool {
	for _, status := range statuses {
		if status == value {
			return true
		}
	}
	return false
}

func (r *repository) SaveSessionTransition(session *models.TreatmentSession, expectedStatuses []string, planFromStatus, planToStatus string) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var current models.TreatmentSession
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&current, "id = ?", session.ID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if !containsStatus(expectedStatuses, current.Status) {
			return ErrInvalidState
		}
		if err := tx.Omit(clause.Associations).Save(session).Error; err != nil {
			return err
		}
		if planFromStatus != "" && planToStatus != "" {
			if err := tx.Model(&models.TreatmentPlan{}).Where("id = ? AND status = ?", session.PlanID, planFromStatus).Update("status", planToStatus).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *repository) AppendSessionNote(sessionID uuid.UUID, note string) (*models.TreatmentSession, error) {
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var session models.TreatmentSession
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&session, "id = ?", sessionID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if strings.TrimSpace(session.Notes) == "" {
			session.Notes = strings.TrimSpace(note)
		} else {
			session.Notes += "\n" + strings.TrimSpace(note)
		}
		return tx.Model(&session).Update("notes", session.Notes).Error
	})
	if err != nil {
		return nil, err
	}
	return r.FindSessionByID(sessionID)
}

func (r *repository) ListDashboardSessions(therapistUserID *uuid.UUID) ([]models.TreatmentSession, map[uuid.UUID]bool, error) {
	var sessions []models.TreatmentSession
	q := sessionPreloads(r.db).Model(&models.TreatmentSession{})
	if therapistUserID != nil {
		q = q.Where("therapist_user_id = ?", *therapistUserID)
	}
	if err := q.Order("session_date desc, scheduled_start_time desc").Limit(500).Find(&sessions).Error; err != nil {
		return nil, nil, err
	}
	requested := map[uuid.UUID]bool{}
	if len(sessions) > 0 {
		ids := make([]uuid.UUID, 0, len(sessions))
		for i := range sessions {
			ids = append(ids, sessions[i].ID)
		}
		var requests []models.TreatmentSessionRescheduleRequest
		if err := r.db.Where("session_id IN ? AND status = ?", ids, models.RescheduleRequestPending).Find(&requests).Error; err != nil {
			return nil, nil, err
		}
		for _, request := range requests {
			requested[request.SessionID] = true
		}
	}
	return sessions, requested, nil
}

func (r *repository) CountCompletedSessions(planID uuid.UUID) (int, error) {
	var count int64
	err := r.db.Model(&models.TreatmentSession{}).Where("plan_id = ? AND status = ?", planID, models.SessionCompleted).Count(&count).Error
	return int(count), err
}

func (r *repository) PatientExists(id uuid.UUID) (bool, error) {
	var count int64
	err := r.db.Model(&models.Patient{}).Where("id = ?", id).Count(&count).Error
	return count > 0, err
}

func (r *repository) EncounterExists(id uuid.UUID) (bool, error) {
	var count int64
	err := r.db.Model(&models.Encounter{}).Where("id = ?", id).Count(&count).Error
	return count > 0, err
}

func (r *repository) FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error) {
	var doctor models.Doctor
	err := r.db.Preload("User").First(&doctor, "user_id = ? AND is_active = true", userID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &doctor, err
}

func (r *repository) FindProcedureType(id uuid.UUID) (*models.ProcedureType, error) {
	var procedure models.ProcedureType
	err := r.db.First(&procedure, "id = ? AND is_active = true", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &procedure, err
}

func (r *repository) TherapistExists(userID uuid.UUID) (bool, error) {
	var count int64
	err := r.db.Model(&models.User{}).Joins("JOIN roles ON roles.id = users.role_id").
		Where("users.id = ? AND roles.name IN ? AND users.is_active = true", userID, []string{models.RoleTherapist, models.RolePanchakarmaDoctor, models.RoleDoctor}).Count(&count).Error
	return count > 0, err
}

func (r *repository) TherapistEligibility(userID, procedureTypeID uuid.UUID) (bool, string, error) {
	var user models.User
	if err := r.db.Joins("JOIN roles ON roles.id = users.role_id").
		Where("users.id = ? AND users.is_active = true AND roles.name IN ?", userID, []string{models.RoleTherapist, models.RolePanchakarmaDoctor, models.RoleDoctor}).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return false, "user is not an active therapist", nil
		}
		return false, "", err
	}
	procedure, err := r.FindProcedureType(procedureTypeID)
	if err != nil {
		return false, "", err
	}
	var configured int64
	if err := r.db.Model(&models.TherapistProcedureEligibility{}).Where("procedure_type_id = ?", procedureTypeID).Count(&configured).Error; err != nil {
		return false, "", err
	}
	if configured > 0 {
		var match int64
		if err := r.db.Model(&models.TherapistProcedureEligibility{}).
			Where("procedure_type_id = ? AND therapist_user_id = ? AND is_eligible = true", procedureTypeID, userID).Count(&match).Error; err != nil {
			return false, "", err
		}
		if match == 0 {
			return false, "therapist is not verified for this therapy", nil
		}
		return true, "", nil
	}
	if required := strings.TrimSpace(procedure.RequiredQualification); required != "" {
		credentials := strings.ToLower(user.Qualification + " " + user.Designation)
		if !strings.Contains(credentials, strings.ToLower(required)) {
			return false, "required qualification: " + required, nil
		}
	}
	return true, "", nil
}

func (r *repository) RoomExists(id uuid.UUID) (bool, error) {
	var count int64
	err := r.db.Model(&models.TreatmentRoom{}).Where("id = ? AND is_active = true", id).Count(&count).Error
	return count > 0, err
}

func (r *repository) ListHolidays(start, end time.Time) ([]models.TreatmentHoliday, error) {
	var holidays []models.TreatmentHoliday
	err := r.db.Where("is_active = true AND holiday_date >= ? AND holiday_date <= ?", start, end).Find(&holidays).Error
	return holidays, err
}

func (r *repository) ListProcedureTypes() ([]models.ProcedureType, error) {
	var list []models.ProcedureType
	err := r.db.Where("is_active = true").Order("category asc, name asc").Find(&list).Error
	return list, err
}

func (r *repository) ListTherapists() ([]models.User, error) {
	var users []models.User
	err := r.db.Joins("JOIN roles ON roles.id = users.role_id").Where("roles.name IN ? AND users.is_active = true", []string{models.RoleTherapist, models.RolePanchakarmaDoctor, models.RoleDoctor}).Order("users.full_name asc").Find(&users).Error
	return users, err
}

func (r *repository) ListRooms() ([]models.TreatmentRoom, error) {
	var rooms []models.TreatmentRoom
	err := r.db.Where("is_active = true").Order("name asc").Find(&rooms).Error
	return rooms, err
}

func (r *repository) CheckSessionAvailability(session *models.TreatmentSession, excludeSessionID *uuid.UUID) error {
	return r.checkSessionAvailability(r.db, session, excludeSessionID, false)
}

func overlap(startA, endA, startB, endB string) bool { return startA < endB && endA > startB }

func (r *repository) lockSchedulingResources(tx *gorm.DB, session *models.TreatmentSession) error {
	date := session.SessionDate.Format("2006-01-02")
	keys := []string{}
	if session.TherapistUserID != nil {
		keys = append(keys, "therapist:"+session.TherapistUserID.String()+":"+date)
	}
	if session.RoomID != nil {
		keys = append(keys, "room:"+session.RoomID.String()+":"+date)
	}
	for _, key := range keys {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(hashtext(?))", key).Error; err != nil {
			return err
		}
	}
	return nil
}

func (r *repository) checkSessionAvailability(db *gorm.DB, session *models.TreatmentSession, excludeSessionID *uuid.UUID, lock bool) error {
	if session.ScheduledStartTime == "" || session.ScheduledEndTime == "" {
		return fmt.Errorf("%w: start and end time are required", ErrInsufficientSchedule)
	}
	if lock {
		if err := r.lockSchedulingResources(db, session); err != nil {
			return err
		}
	}
	date := session.SessionDate.Format("2006-01-02")
	var holiday models.TreatmentHoliday
	if err := db.Where("holiday_date = ? AND is_active = true", date).First(&holiday).Error; err == nil {
		return fmt.Errorf("%w: %s is a hospital holiday (%s)", ErrSchedulingConflict, date, holiday.Name)
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	activeStatuses := []string{models.SessionScheduled, models.SessionConfirmed, models.SessionInProgress}
	if session.TherapistUserID != nil {
		var windowCount int64
		if err := db.Model(&models.TherapistAvailability{}).Where("therapist_user_id = ? AND is_active = true", *session.TherapistUserID).Count(&windowCount).Error; err != nil {
			return err
		}
		if windowCount > 0 {
			var matching int64
			if err := db.Model(&models.TherapistAvailability{}).
				Where("therapist_user_id = ? AND weekday = ? AND is_active = true AND start_time <= ? AND end_time >= ?", *session.TherapistUserID, int(session.SessionDate.Weekday()), session.ScheduledStartTime, session.ScheduledEndTime).
				Count(&matching).Error; err != nil {
				return err
			}
			if matching == 0 {
				return fmt.Errorf("%w: therapist is outside configured working hours", ErrSchedulingConflict)
			}
		}
		var timeOff []models.TherapistTimeOff
		if err := db.Where("therapist_user_id = ? AND start_date <= ? AND end_date >= ?", *session.TherapistUserID, date, date).Find(&timeOff).Error; err != nil {
			return err
		}
		for _, off := range timeOff {
			if off.StartTime == "" || off.EndTime == "" || overlap(session.ScheduledStartTime, session.ScheduledEndTime, off.StartTime, off.EndTime) {
				message := "therapist is unavailable"
				if off.Reason != "" {
					message += ": " + off.Reason
				}
				return fmt.Errorf("%w: %s", ErrSchedulingConflict, message)
			}
		}
		q := db.Model(&models.TreatmentSession{}).
			Where("session_date = ? AND therapist_user_id = ? AND status IN ? AND scheduled_start_time < ? AND scheduled_end_time > ?", date, *session.TherapistUserID, activeStatuses, session.ScheduledEndTime, session.ScheduledStartTime)
		if excludeSessionID != nil {
			q = q.Where("id <> ?", *excludeSessionID)
		}
		var count int64
		if err := q.Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return fmt.Errorf("%w: therapist is already booked for this time", ErrSchedulingConflict)
		}
	}
	if session.RoomID != nil {
		ok, err := r.RoomExists(*session.RoomID)
		if err != nil {
			return err
		}
		if !ok {
			return fmt.Errorf("%w: treatment room is inactive or missing", ErrSchedulingConflict)
		}
		q := db.Model(&models.TreatmentSession{}).
			Where("session_date = ? AND room_id = ? AND status IN ? AND scheduled_start_time < ? AND scheduled_end_time > ?", date, *session.RoomID, activeStatuses, session.ScheduledEndTime, session.ScheduledStartTime)
		if excludeSessionID != nil {
			q = q.Where("id <> ?", *excludeSessionID)
		}
		var count int64
		if err := q.Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return fmt.Errorf("%w: treatment room is already booked for this time", ErrSchedulingConflict)
		}
	}
	return nil
}

func optionalUUIDEqual(a, b *uuid.UUID) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

func isFutureScheduled(session *models.TreatmentSession, now time.Time) bool {
	day := session.SessionDate.Format("2006-01-02")
	today := now.Format("2006-01-02")
	return day > today || (day == today && session.ScheduledStartTime > now.Format("15:04"))
}

func (r *repository) ReassignPlanTherapistTx(planID uuid.UUID, oldTherapistID, therapistID *uuid.UUID, actorID uuid.UUID, reason string, eligibleSessionIDs []uuid.UUID) (int, error) {
	updated := 0
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var plan models.TreatmentPlan
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&plan, "id = ?", planID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if plan.Status == models.TreatmentCompleted || plan.Status == models.TreatmentCancelled {
			return ErrInvalidState
		}
		if !optionalUUIDEqual(plan.AssignedTherapistUserID, oldTherapistID) {
			return fmt.Errorf("%w: plan therapist changed concurrently", ErrSchedulingConflict)
		}
		for _, sessionID := range eligibleSessionIDs {
			var session models.TreatmentSession
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&session, "id = ? AND plan_id = ?", sessionID, planID).Error; err != nil {
				return err
			}
			if session.Status != models.SessionScheduled || session.TherapistOverridden || !optionalUUIDEqual(session.TherapistUserID, oldTherapistID) || !isFutureScheduled(&session, time.Now()) {
				return fmt.Errorf("%w: eligible session set changed concurrently", ErrSchedulingConflict)
			}
			candidate := session
			candidate.TherapistUserID = therapistID
			if err := r.checkSessionAvailability(tx, &candidate, &session.ID, true); err != nil {
				return err
			}
			if err := tx.Model(&session).Update("therapist_user_id", therapistID).Error; err != nil {
				return err
			}
			updated++
		}
		if err := tx.Model(&plan).Update("assigned_therapist_user_id", therapistID).Error; err != nil {
			return err
		}
		return tx.Create(&models.TherapistReassignmentAudit{PlanID: planID, Scope: "PLAN", FromTherapistID: oldTherapistID, ToTherapistID: therapistID, ChangedByUserID: actorID, Reason: reason, EligibleSessions: len(eligibleSessionIDs), UpdatedSessions: updated}).Error
	})
	return updated, err
}

func (r *repository) ReassignSessionTherapistTx(sessionID, therapistID, actorID uuid.UUID, reason string) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var session models.TreatmentSession
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&session, "id = ?", sessionID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if !containsStatus([]string{models.SessionScheduled, models.SessionConfirmed}, session.Status) || !isFutureScheduled(&session, time.Now()) {
			return ErrInvalidState
		}
		candidate := session
		candidate.TherapistUserID = &therapistID
		if err := r.checkSessionAvailability(tx, &candidate, &session.ID, true); err != nil {
			return err
		}
		from := session.TherapistUserID
		if err := tx.Model(&session).Updates(map[string]interface{}{"therapist_user_id": therapistID, "therapist_overridden": true}).Error; err != nil {
			return err
		}
		return tx.Create(&models.TherapistReassignmentAudit{PlanID: session.PlanID, SessionID: &session.ID, Scope: "SESSION", FromTherapistID: from, ToTherapistID: &therapistID, ChangedByUserID: actorID, Reason: reason, EligibleSessions: 1, UpdatedSessions: 1}).Error
	})
}

func (r *repository) RescheduleSessionTx(originalID uuid.UUID, replacement *models.TreatmentSession, actorID uuid.UUID, reason string, requestID *uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var original models.TreatmentSession
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&original, "id = ?", originalID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if !containsStatus([]string{models.SessionScheduled, models.SessionConfirmed, models.SessionNoShow}, original.Status) {
			return ErrInvalidState
		}
		if replacement.ID == uuid.Nil {
			replacement.ID = uuid.New()
		}
		replacement.PlanID = original.PlanID
		replacement.SessionNumber = original.SessionNumber
		replacement.RescheduledFromSessionID = &original.ID
		replacement.ScheduleKey = fmt.Sprintf("%s:reschedule:%s", original.PlanID, replacement.ID)
		if err := r.checkSessionAvailability(tx, replacement, &original.ID, true); err != nil {
			return err
		}
		if err := tx.Model(&original).Updates(map[string]interface{}{
			"status": models.SessionRescheduled,
			"reschedule_reason": reason, "status_reason": reason, "status_updated_by_user_id": actorID,
		}).Error; err != nil {
			return err
		}
		if err := tx.Omit(clause.Associations).Create(replacement).Error; err != nil {
			return err
		}
		if err := tx.Model(&original).Update("rescheduled_to_session_id", replacement.ID).Error; err != nil {
			return err
		}
		if err := tx.Model(&models.TreatmentPlan{}).Where("id = ? AND (end_date IS NULL OR end_date < ?)", original.PlanID, replacement.SessionDate).Update("end_date", replacement.SessionDate).Error; err != nil {
			return err
		}
		if requestID != nil {
			now := time.Now()
			result := tx.Model(&models.TreatmentSessionRescheduleRequest{}).
				Where("id = ? AND session_id = ? AND status = ?", *requestID, original.ID, models.RescheduleRequestPending).
				Updates(map[string]interface{}{"status": models.RescheduleRequestApproved, "reviewed_by_user_id": actorID, "reviewed_at": now})
			if result.Error != nil {
				return result.Error
			}
			if result.RowsAffected != 1 {
				return fmt.Errorf("%w: reschedule request is no longer pending", ErrInvalidState)
			}
		}
		return nil
	})
}

func (r *repository) TodaySessions(therapistUserID *uuid.UUID) ([]models.TreatmentPlan, error) {
	today := time.Now().Format("2006-01-02")
	var plans []models.TreatmentPlan
	query := r.db.Preload("Patient").Preload("ProcedureType").Preload("Doctor.User").
		Preload("AssignedTherapistUser").Preload("Sessions", "session_date = ?", today).
		Where("status IN ?", []string{models.TreatmentApproved, models.TreatmentInProgress})
	if therapistUserID != nil {
		query = query.Where("EXISTS (SELECT 1 FROM treatment_sessions ts WHERE ts.plan_id = treatment_plans.id AND ts.session_date = ? AND ts.therapist_user_id = ?)", today, *therapistUserID)
	} else {
		query = query.Where("EXISTS (SELECT 1 FROM treatment_sessions ts WHERE ts.plan_id = treatment_plans.id AND ts.session_date = ?)", today)
	}
	err := query.Order("created_at ASC").Find(&plans).Error
	return plans, err
}

func (r *repository) GetUserRoleName(userID uuid.UUID) (string, error) {
	var user models.User
	err := r.db.Preload("Role").First(&user, "id = ?", userID).Error
	if err != nil {
		return "", err
	}
	return user.Role.Name, nil
}

func (r *repository) UpdateRescheduleRequest(requestID uuid.UUID, status, reviewNotes string, reviewerID uuid.UUID, now time.Time) error {
	result := r.db.Model(&models.TreatmentSessionRescheduleRequest{}).
		Where("id = ? AND status = ?", requestID, models.RescheduleRequestPending).
		Updates(map[string]interface{}{"status": status, "review_notes": reviewNotes, "reviewed_by_user_id": reviewerID, "reviewed_at": now})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected != 1 {
		return fmt.Errorf("%w: reschedule request is no longer pending", ErrInvalidState)
	}
	return nil
}

func (r *repository) CreateRescheduleRequest(request *models.TreatmentSessionRescheduleRequest) error {
	var count int64
	if err := r.db.Model(&models.TreatmentSessionRescheduleRequest{}).Where("session_id = ? AND status = ?", request.SessionID, models.RescheduleRequestPending).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return fmt.Errorf("%w: a reschedule request is already pending", ErrInvalidState)
	}
	return r.db.Create(request).Error
}
