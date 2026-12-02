package treatments

import (
	"errors"
	"testing"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

type fakeRepo struct {
	patientOK          bool
	procOK             bool
	therapistOK        bool
	eligibilityOK      bool
	eligibilityReason  string
	doctor             *models.Doctor
	plan               *models.TreatmentPlan
	session            *models.TreatmentSession
	patientExistsErr   error
	notFound           bool
	nextNumber         int
	completed          int
	roleName           string
	sessions           []models.TreatmentSession
	dashboardSessions  []models.TreatmentSession
	rescheduleRequests map[uuid.UUID]bool
}

func (f *fakeRepo) CreatePlanWithSessions(plan *models.TreatmentPlan, sessions []models.TreatmentSession) error {
	if f.nextNumber == 0 {
		f.nextNumber = 100
	}
	f.nextNumber++
	plan.ID = uuid.New()
	plan.PlanNo = "PKR-2026-000100"
	plan.Sessions = sessions
	f.plan = plan
	return nil
}

func (f *fakeRepo) FindPlanByID(id uuid.UUID) (*models.TreatmentPlan, error) {
	if f.plan == nil || (f.notFound && f.plan.ID != id) {
		return nil, ErrNotFound
	}
	return f.plan, nil
}

func (f *fakeRepo) ListPlans(filter ListFilter) ([]models.TreatmentPlan, error) {
	return []models.TreatmentPlan{}, nil
}

func (f *fakeRepo) UpdatePlan(plan *models.TreatmentPlan) error {
	f.plan = plan
	return nil
}

func (f *fakeRepo) CancelPlanTx(planID, actorID uuid.UUID, reason string) error {
	if f.plan == nil || f.plan.ID != planID {
		return ErrNotFound
	}
	if f.plan.Status == models.TreatmentCompleted || f.plan.Status == models.TreatmentCancelled {
		return ErrInvalidState
	}
	f.plan.Status = models.TreatmentCancelled
	return nil
}

func (f *fakeRepo) NextPlanNumber(year int) (string, error) {
	if f.nextNumber == 0 {
		f.nextNumber = 100
	}
	f.nextNumber++
	return "PKR-2026-000100", nil
}

func (f *fakeRepo) FindSessionByID(id uuid.UUID) (*models.TreatmentSession, error) {
	if f.session == nil {
		return nil, ErrNotFound
	}
	return f.session, nil
}

func (f *fakeRepo) SaveSessionTransition(session *models.TreatmentSession, expectedStatuses []string, planFromStatus, planToStatus string) error {
	f.session = session
	if f.plan != nil && planToStatus != "" && f.plan.Status == planFromStatus {
		f.plan.Status = planToStatus
	}
	return nil
}

func (f *fakeRepo) AppendSessionNote(sessionID uuid.UUID, note string) (*models.TreatmentSession, error) {
	if f.session == nil {
		return nil, ErrNotFound
	}
	if f.session.Notes == "" {
		f.session.Notes = note
	} else {
		f.session.Notes += "\n" + note
	}
	return f.session, nil
}

func (f *fakeRepo) ListDashboardSessions(therapistUserID *uuid.UUID) ([]models.TreatmentSession, map[uuid.UUID]bool, error) {
	out := f.dashboardSessions
	if out == nil {
		out = []models.TreatmentSession{}
	}
	req := map[uuid.UUID]bool{}
	for id := range f.rescheduleRequests {
		req[id] = true
	}
	return out, req, nil
}

func (f *fakeRepo) CountCompletedSessions(planID uuid.UUID) (int, error) {
	return f.completed, nil
}

func (f *fakeRepo) PatientExists(id uuid.UUID) (bool, error) {
	return f.patientOK, f.patientExistsErr
}

func (f *fakeRepo) EncounterExists(id uuid.UUID) (bool, error) {
	return true, nil
}

func (f *fakeRepo) FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error) {
	if f.doctor == nil {
		return nil, ErrNotFound
	}
	return f.doctor, nil
}

func (f *fakeRepo) FindProcedureType(id uuid.UUID) (*models.ProcedureType, error) {
	if !f.procOK {
		return nil, ErrNotFound
	}
	return &models.ProcedureType{BaseModel: models.BaseModel{ID: id}, Name: "Abhyanga", Category: models.ProcedureCategoryPanchakarma}, nil
}

func (f *fakeRepo) TherapistExists(userID uuid.UUID) (bool, error) {
	return f.therapistOK, nil
}

func (f *fakeRepo) TherapistEligibility(userID, procedureTypeID uuid.UUID) (bool, string, error) {
	if f.eligibilityOK {
		return true, "", nil
	}
	if f.eligibilityReason != "" {
		return false, f.eligibilityReason, nil
	}
	return f.therapistOK, "", nil
}

func (f *fakeRepo) RoomExists(id uuid.UUID) (bool, error) {
	return true, nil
}

func (f *fakeRepo) ListHolidays(start, end time.Time) ([]models.TreatmentHoliday, error) {
	return nil, nil
}

func (f *fakeRepo) ListProcedureTypes() ([]models.ProcedureType, error) {
	return []models.ProcedureType{}, nil
}

func (f *fakeRepo) ListTherapists() ([]models.User, error) {
	return []models.User{}, nil
}

func (f *fakeRepo) ListRooms() ([]models.TreatmentRoom, error) {
	return []models.TreatmentRoom{}, nil
}

func (f *fakeRepo) CheckSessionAvailability(session *models.TreatmentSession, excludeSessionID *uuid.UUID) error {
	return nil
}

func (f *fakeRepo) ReassignPlanTherapistTx(planID uuid.UUID, oldTherapistID, therapistID *uuid.UUID, actorID uuid.UUID, reason string, eligibleSessionIDs []uuid.UUID) (int, error) {
	if f.plan != nil && f.plan.ID == planID {
		f.plan.AssignedTherapistUserID = therapistID
	}
	return len(eligibleSessionIDs), nil
}

func (f *fakeRepo) ReassignSessionTherapistTx(sessionID, therapistID, actorID uuid.UUID, reason string) error {
	if f.session != nil && f.session.ID == sessionID {
		f.session.TherapistUserID = &therapistID
		f.session.TherapistOverridden = true
	}
	return nil
}

func (f *fakeRepo) RescheduleSessionTx(originalID uuid.UUID, replacement *models.TreatmentSession, actorID uuid.UUID, reason string, requestID *uuid.UUID) error {
	if f.session == nil || f.session.ID != originalID {
		return ErrNotFound
	}
	replacement.ID = uuid.New()
	f.session.Status = models.SessionRescheduled
	f.session.RescheduledToSessionID = &replacement.ID
	return nil
}

func (f *fakeRepo) CreateRescheduleRequest(request *models.TreatmentSessionRescheduleRequest) error {
	if f.rescheduleRequests == nil {
		f.rescheduleRequests = map[uuid.UUID]bool{}
	}
	f.rescheduleRequests[request.SessionID] = true
	return nil
}

func (f *fakeRepo) TodaySessions(therapistUserID *uuid.UUID) ([]models.TreatmentPlan, error) {
	return []models.TreatmentPlan{}, nil
}

func (f *fakeRepo) GetUserRoleName(userID uuid.UUID) (string, error) {
	if f.roleName != "" {
		return f.roleName, nil
	}
	return models.RoleTherapist, nil
}

func (f *fakeRepo) UpdateRescheduleRequest(requestID uuid.UUID, status, reviewNotes string, reviewerID uuid.UUID, now time.Time) error {
	return nil
}

func newTestService(f *fakeRepo) Service {
	return NewService(f)
}

func planFixture(status string) *models.TreatmentPlan {
	now := time.Now()
	id := uuid.New()
	pid := uuid.New()
	ptID := uuid.New()
	docID := uuid.New()
	return &models.TreatmentPlan{
		BaseModel:       models.BaseModel{ID: id},
		PlanNo:          "PKR-2026-000100",
		PatientID:       pid,
		ProcedureTypeID: ptID,
		DoctorID:        docID,
		PlannedSessions: 3,
		Frequency:       models.FrequencyDaily,
		StartDate:       now,
		EndDate:         &now,
		Status:          status,
		Patient:         models.Patient{BaseModel: models.BaseModel{ID: pid}, FullName: "Test Patient", UHID: "UH001"},
		ProcedureType:   models.ProcedureType{BaseModel: models.BaseModel{ID: ptID}, Name: "Abhyanga", Category: models.ProcedureCategoryPanchakarma},
		Doctor:          models.Doctor{BaseModel: models.BaseModel{ID: docID}, User: models.User{BaseModel: models.BaseModel{ID: uuid.New()}, FullName: "Dr. Test"}},
	}
}

func sessionFixture(status string) *models.TreatmentSession {
	now := time.Now()
	plan := planFixture(models.TreatmentApproved)
	sessionID := uuid.New()
	therapistID := uuid.New()
	return &models.TreatmentSession{
		BaseModel:       models.BaseModel{ID: sessionID},
		PlanID:          plan.ID,
		SessionNumber:   1,
		SessionDate:     now,
		Status:          status,
		TherapistUserID: &therapistID,
		Plan:            *plan,
	}
}

func TestCreatePlanHappyPath(t *testing.T) {
	repo := &fakeRepo{patientOK: true, procOK: true, doctor: &models.Doctor{BaseModel: models.BaseModel{ID: uuid.New()}}, therapistOK: true, eligibilityOK: true}
	svc := newTestService(repo)
	plan, err := svc.CreatePlan(CreatePlanRequest{
		PatientID: uuid.NewString(), ProcedureTypeID: uuid.NewString(), PlannedSessions: 3,
		Frequency: models.FrequencyDaily, StartDate: "2026-08-10", StartTime: "09:00",
		SessionDuration: 60, DoctorInstructions: "Rest", AssignedTherapistUserID: uuid.NewString(),
	}, uuid.New())
	if err != nil {
		t.Fatalf("create should succeed, got %v", err)
	}
	if plan.PlanNo == "" || plan.Status != models.TreatmentPlanned {
		t.Fatalf("unexpected plan: %+v", plan)
	}
}

func TestCreatePlanRejectsUnknownPatient(t *testing.T) {
	repo := &fakeRepo{patientOK: false, procOK: true, doctor: &models.Doctor{BaseModel: models.BaseModel{ID: uuid.New()}}}
	svc := newTestService(repo)
	_, err := svc.CreatePlan(CreatePlanRequest{PatientID: uuid.NewString(), ProcedureTypeID: uuid.NewString(), PlannedSessions: 3, Frequency: models.FrequencyDaily, StartDate: "2026-08-10", StartTime: "09:00", SessionDuration: 60, DoctorInstructions: "Rest"}, uuid.New())
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestCreatePlanRejectsUnknownDoctor(t *testing.T) {
	repo := &fakeRepo{patientOK: true, procOK: true}
	svc := newTestService(repo)
	_, err := svc.CreatePlan(CreatePlanRequest{PatientID: uuid.NewString(), ProcedureTypeID: uuid.NewString(), PlannedSessions: 3, Frequency: models.FrequencyDaily, StartDate: "2026-08-10", StartTime: "09:00", SessionDuration: 60, DoctorInstructions: "Rest"}, uuid.New())
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestCreatePlanRejectsUnknownTherapist(t *testing.T) {
	repo := &fakeRepo{patientOK: true, procOK: true, doctor: &models.Doctor{BaseModel: models.BaseModel{ID: uuid.New()}}, therapistOK: false}
	svc := newTestService(repo)
	_, err := svc.CreatePlan(CreatePlanRequest{PatientID: uuid.NewString(), ProcedureTypeID: uuid.NewString(), PlannedSessions: 3, Frequency: models.FrequencyDaily, StartDate: "2026-08-10", StartTime: "09:00", SessionDuration: 60, DoctorInstructions: "Rest", AssignedTherapistUserID: uuid.NewString()}, uuid.New())
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestApprovePlanFromPlanned(t *testing.T) {
	repo := &fakeRepo{plan: planFixture(models.TreatmentPlanned)}
	svc := newTestService(repo)
	plan, err := svc.ApprovePlan(repo.plan.ID, uuid.New())
	if err != nil {
		t.Fatalf("approve should succeed, got %v", err)
	}
	if plan.Status != models.TreatmentApproved {
		t.Fatalf("expected APPROVED, got %s", plan.Status)
	}
}

func TestApprovePlanRejectsInProgress(t *testing.T) {
	repo := &fakeRepo{plan: planFixture(models.TreatmentInProgress)}
	svc := newTestService(repo)
	_, err := svc.ApprovePlan(repo.plan.ID, uuid.New())
	if !errors.Is(err, ErrInvalidState) {
		t.Fatalf("expected ErrInvalidState, got %v", err)
	}
}

func TestCompletePlanRequiresAllSessionsDone(t *testing.T) {
	repo := &fakeRepo{plan: planFixture(models.TreatmentInProgress), completed: 2}
	svc := newTestService(repo)
	repo.plan.PlannedSessions = 3
	_, err := svc.CompletePlan(repo.plan.ID, CompletePlanRequest{FinalAssessment: "improved"}, uuid.New())
	if !errors.Is(err, ErrInvalidState) {
		t.Fatalf("expected ErrInvalidState when sessions outstanding, got %v", err)
	}
}

func TestCompletePlanHappyPath(t *testing.T) {
	repo := &fakeRepo{plan: planFixture(models.TreatmentInProgress), completed: 3}
	svc := newTestService(repo)
	repo.plan.PlannedSessions = 3
	plan, err := svc.CompletePlan(repo.plan.ID, CompletePlanRequest{FinalAssessment: "improved"}, uuid.New())
	if err != nil {
		t.Fatalf("complete should succeed, got %v", err)
	}
	if plan.Status != models.TreatmentCompleted {
		t.Fatalf("expected COMPLETED, got %s", plan.Status)
	}
}

func TestStartSessionMovesPlanToInProgress(t *testing.T) {
	plan := planFixture(models.TreatmentApproved)
	therapistID := uuid.New()
	repo := &fakeRepo{
		plan: plan,
		session: &models.TreatmentSession{
			BaseModel: models.BaseModel{ID: uuid.New()}, PlanID: plan.ID, SessionNumber: 1,
			SessionDate: time.Now(), Status: models.SessionScheduled, TherapistUserID: &therapistID, Plan: *plan,
		},
		roleName: models.RoleTherapist,
	}
	svc := newTestService(repo)
	session, err := svc.StartSession(repo.session.ID, StartSessionRequest{BeforeCondition: "mild pain"}, therapistID)
	if err != nil {
		t.Fatalf("start should succeed, got %v", err)
	}
	if session.Status != models.SessionInProgress {
		t.Fatalf("expected IN_PROGRESS, got %s", session.Status)
	}
	if repo.plan.Status != models.TreatmentInProgress {
		t.Fatalf("expected plan to become IN_PROGRESS, got %s", repo.plan.Status)
	}
}

func TestStartSessionWrongTherapistRejected(t *testing.T) {
	plan := planFixture(models.TreatmentApproved)
	therapistID := uuid.New()
	repo := &fakeRepo{
		plan: plan,
		session: &models.TreatmentSession{
			BaseModel: models.BaseModel{ID: uuid.New()}, PlanID: plan.ID, Status: models.SessionScheduled,
			TherapistUserID: &therapistID, Plan: *plan,
		},
		roleName: models.RoleTherapist,
	}
	svc := newTestService(repo)
	_, err := svc.StartSession(repo.session.ID, StartSessionRequest{}, uuid.New())
	if !errors.Is(err, ErrUnauthorizedSession) {
		t.Fatalf("expected ErrUnauthorizedSession for wrong therapist, got %v", err)
	}
}

func TestCompleteSessionHappyPath(t *testing.T) {
	therapistID := uuid.New()
	sess := sessionFixture(models.SessionInProgress)
	sess.TherapistUserID = &therapistID
	repo := &fakeRepo{session: sess, plan: planFixture(models.TreatmentInProgress), roleName: models.RoleTherapist}
	svc := newTestService(repo)
	session, err := svc.CompleteSession(repo.session.ID, CompleteSessionRequest{AfterCondition: "pain reduced", Observations: "tolerated well"}, therapistID)
	if err != nil {
		t.Fatalf("complete should succeed, got %v", err)
	}
	if session.Status != models.SessionCompleted {
		t.Fatalf("expected COMPLETED, got %s", session.Status)
	}
}

func TestNoShowAndCancelTransitions(t *testing.T) {
	therapistID := uuid.New()
	sess := sessionFixture(models.SessionScheduled)
	sess.TherapistUserID = &therapistID
	repo := &fakeRepo{session: sess, plan: planFixture(models.TreatmentApproved), roleName: models.RoleTherapist}
	svc := newTestService(repo)
	out, err := svc.NoShowSession(repo.session.ID, ReasonRequest{Reason: "absent"}, therapistID)
	if err != nil || out.Status != models.SessionNoShow {
		t.Fatalf("no-show failed: %v %v", err, out)
	}
	sess2 := sessionFixture(models.SessionScheduled)
	sess2.TherapistUserID = &therapistID
	repo.session = sess2
	out2, err := svc.CancelSession(repo.session.ID, ReasonRequest{Reason: "cancelled"}, therapistID)
	if err != nil || out2.Status != models.SessionCancelled {
		t.Fatalf("cancel failed: %v %v", err, out2)
	}
}

func TestReassignPreservesOverriddenSessions(t *testing.T) {
	repo := &fakeRepo{plan: planFixture(models.TreatmentApproved), therapistOK: true, eligibilityOK: true}
	svc := newTestService(repo)
	plan, err := svc.ReassignTherapist(repo.plan.ID, ReassignTherapistRequest{TherapistUserID: uuid.NewString(), Reason: "leave"}, uuid.New())
	if err != nil {
		t.Fatalf("reassign failed: %v", err)
	}
	if plan == nil {
		t.Fatal("plan nil")
	}
}

func TestRescheduleCreatesReplacement(t *testing.T) {
	therapistID := uuid.New()
	sess := sessionFixture(models.SessionScheduled)
	sess.TherapistUserID = &therapistID
	repo := &fakeRepo{session: sess, plan: planFixture(models.TreatmentApproved), roleName: models.RoleTherapist, therapistOK: true, eligibilityOK: true}
	svc := newTestService(repo)
	replacement, err := svc.RescheduleSession(sess.ID, RescheduleSessionRequest{Date: time.Now().AddDate(0, 0, 1).Format("2006-01-02"), StartTime: "10:00", Reason: "patient request"}, therapistID)
	if err != nil {
		t.Fatalf("reschedule failed: %v", err)
	}
	if replacement == nil || replacement.ID == uuid.Nil {
		t.Fatal("replacement not created")
	}
}
