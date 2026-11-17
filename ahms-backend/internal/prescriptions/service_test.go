package prescriptions

import (
	"errors"
	"strings"
	"testing"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// fakeRepo is an in-memory Repository that mirrors the real state machine so
// service-level behaviour (wiring, idempotency, reason validation) can be
// tested without a database.
type fakeRepo struct {
	encounterExists bool
	doctor          *models.Doctor
	saved           *models.Prescription
	doctorErr       error

	history      []models.PrescriptionStatusHistory
	lastReason   string
	createdActor uuid.UUID
}

func (f *fakeRepo) FindByEncounterID(encounterID uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	return nil, ErrNotFound
}

func (f *fakeRepo) FindByID(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	if f.saved != nil && f.saved.ID == id {
		return f.saved, nil
	}
	return nil, ErrNotFound
}

func (f *fakeRepo) FindByIDForPrint(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	if f.saved != nil && f.saved.ID == id {
		return f.saved, nil
	}
	return nil, ErrNotFound
}

func (f *fakeRepo) List(in ListInput, scope *models.DataScope) ([]models.Prescription, error) {
	if f.saved == nil {
		return nil, nil
	}
	return []models.Prescription{*f.saved}, nil
}

func (f *fakeRepo) CreateWithItems(p *models.Prescription, items []models.PrescriptionItem, actorID uuid.UUID) error {
	p.ID = uuid.New()
	p.Items = items
	f.saved = p
	f.createdActor = actorID
	f.record("", models.PrescriptionPrescribed, "Prescription created", actorID)
	return nil
}

func (f *fakeRepo) UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Prescription, error) {
	if f.saved != nil && f.saved.ID == id {
		f.saved.Status = status
		return f.saved, nil
	}
	return nil, ErrNotFound
}

func (f *fakeRepo) FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error) {
	if f.doctorErr != nil {
		return nil, f.doctorErr
	}
	return f.doctor, nil
}

func (f *fakeRepo) FindEncounterByID(id uuid.UUID, scope *models.DataScope) (*models.Encounter, error) {
	if !f.encounterExists {
		return nil, ErrNotFound
	}
	var docID uuid.UUID
	if f.doctor != nil {
		docID = f.doctor.ID
	}
	return &models.Encounter{BaseModel: models.BaseModel{ID: id}, DoctorID: docID}, nil
}

func (f *fakeRepo) Verify(id uuid.UUID, userID uuid.UUID, scope *models.DataScope) (*models.Prescription, bool, error) {
	return f.transition(id, models.PrescriptionVerified, "", userID)
}

func (f *fakeRepo) Cancel(id uuid.UUID, userID uuid.UUID, reason string, scope *models.DataScope) (*models.Prescription, bool, error) {
	return f.transition(id, models.PrescriptionCancelled, reason, userID)
}

func (f *fakeRepo) ListStatusHistory(id uuid.UUID, scope *models.DataScope) ([]models.PrescriptionStatusHistory, error) {
	if _, err := f.FindByID(id, scope); err != nil {
		return nil, err
	}
	return f.history, nil
}

func (f *fakeRepo) transition(id uuid.UUID, to, reason string, userID uuid.UUID) (*models.Prescription, bool, error) {
	if f.saved == nil || f.saved.ID != id {
		return nil, false, ErrNotFound
	}
	if f.saved.Status == to {
		return f.saved, true, nil
	}
	if to == models.PrescriptionCancelled {
		if f.saved.Status == models.PrescriptionDispensed {
			return nil, false, ErrFullyDispensed
		}
		hasQuantity := false
		fully := true
		for _, it := range f.saved.Items {
			if it.Quantity <= 0 {
				continue
			}
			hasQuantity = true
			if it.DispensedQty < it.Quantity {
				fully = false
				break
			}
		}
		if hasQuantity && fully {
			return nil, false, ErrFullyDispensed
		}
	}
	if !models.CanTransitionPrescription(f.saved.Status, to) {
		return nil, false, ErrInvalidTransition
	}
	from := f.saved.Status
	f.saved.Status = to
	f.lastReason = reason
	f.record(from, to, reason, userID)
	return f.saved, false, nil
}

func (f *fakeRepo) record(from, to, reason string, userID uuid.UUID) {
	f.history = append(f.history, models.PrescriptionStatusHistory{
		BaseModel:       models.BaseModel{ID: uuid.New()},
		PrescriptionID:  f.saved.ID,
		FromStatus:      from,
		ToStatus:        to,
		Reason:          reason,
		ChangedByUserID: userID,
	})
}

func newTestService(f *fakeRepo) Service {
	return NewService(f)
}

func newRx(status string, items ...models.PrescriptionItem) *models.Prescription {
	return &models.Prescription{
		BaseModel: models.BaseModel{ID: uuid.New()},
		Status:    status,
		Items:     items,
	}
}

func TestPrescriptionCreateHappyPath(t *testing.T) {
	doctor := &models.Doctor{BaseModel: models.BaseModel{ID: uuid.New()}}
	repo := &fakeRepo{encounterExists: true, doctor: doctor}
	svc := newTestService(repo)
	doctorUserID := uuid.New()

	p, err := svc.Create(uuid.New(), CreatePrescriptionRequest{
		Notes: "take with warm milk",
		Items: []PrescriptionItemInput{
			{Medicine: "Chyawanprash", Dose: "10gm", Frequency: "2x daily", Quantity: 30},
		},
	}, doctorUserID, nil)

	if err != nil {
		t.Fatalf("create should succeed, got %v", err)
	}
	if p.Status != models.PrescriptionPrescribed {
		t.Fatalf("expected PRESCRIBED status, got %s", p.Status)
	}
	if p.DoctorID != doctor.ID {
		t.Fatal("doctor id should be resolved from the caller")
	}
	if len(p.Items) != 1 || p.Items[0].Medicine != "Chyawanprash" {
		t.Fatal("prescription items should be persisted")
	}
	if repo.createdActor != doctorUserID {
		t.Fatal("the creating user should be forwarded for the initial history row")
	}
	if len(repo.history) != 1 || repo.history[0].FromStatus != "" || repo.history[0].ToStatus != models.PrescriptionPrescribed {
		t.Fatalf("creation must record an initial history row, got %+v", repo.history)
	}
}

func TestPrescriptionCreateRejectsMissingEncounter(t *testing.T) {
	doctor := &models.Doctor{BaseModel: models.BaseModel{ID: uuid.New()}}
	repo := &fakeRepo{encounterExists: false, doctor: doctor}
	svc := newTestService(repo)

	_, err := svc.Create(uuid.New(), CreatePrescriptionRequest{
		Items: []PrescriptionItemInput{{Medicine: "Chyawanprash"}},
	}, uuid.New(), nil)

	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestPrescriptionCreateUsesEncounterDoctor(t *testing.T) {
	doctor := &models.Doctor{BaseModel: models.BaseModel{ID: uuid.New()}}
	repo := &fakeRepo{encounterExists: true, doctor: doctor}
	svc := newTestService(repo)

	p, err := svc.Create(uuid.New(), CreatePrescriptionRequest{
		Items: []PrescriptionItemInput{{Medicine: "Chyawanprash"}},
	}, uuid.New(), nil)

	if err != nil {
		t.Fatalf("create should succeed, got %v", err)
	}
	if p.DoctorID != doctor.ID {
		t.Fatal("doctor should be resolved from the encounter")
	}
}

func TestPrescriptionVerifyHappyPath(t *testing.T) {
	rx := newRx(models.PrescriptionPrescribed)
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)
	pharmacist := uuid.New()

	p, duplicate, err := svc.Verify(rx.ID, pharmacist, nil)
	if err != nil {
		t.Fatalf("verify should succeed, got %v", err)
	}
	if duplicate {
		t.Fatal("first verification is not a duplicate")
	}
	if p.Status != models.PrescriptionVerified {
		t.Fatalf("expected VERIFIED, got %s", p.Status)
	}
	last := repo.history[len(repo.history)-1]
	if last.FromStatus != models.PrescriptionPrescribed || last.ToStatus != models.PrescriptionVerified {
		t.Fatalf("history row should record PRESCRIBED → VERIFIED, got %+v", last)
	}
	if last.ChangedByUserID != pharmacist {
		t.Fatal("history must record the acting user")
	}
}

func TestPrescriptionVerifyIsIdempotent(t *testing.T) {
	rx := newRx(models.PrescriptionVerified)
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)

	p, duplicate, err := svc.Verify(rx.ID, uuid.New(), nil)
	if err != nil {
		t.Fatalf("re-verify should be an idempotent success, got %v", err)
	}
	if !duplicate {
		t.Fatal("re-verify must be reported as duplicate")
	}
	if p.Status != models.PrescriptionVerified {
		t.Fatalf("status must stay VERIFIED, got %s", p.Status)
	}
	if len(repo.history) != 0 {
		t.Fatal("an idempotent replay must not append history")
	}
}

func TestPrescriptionVerifyRejectsInvalidTransition(t *testing.T) {
	rx := newRx(models.PrescriptionCancelled)
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)

	_, _, err := svc.Verify(rx.ID, uuid.New(), nil)
	if !errors.Is(err, ErrInvalidTransition) {
		t.Fatalf("expected ErrInvalidTransition, got %v", err)
	}
}

func TestPrescriptionVerifyNotFound(t *testing.T) {
	repo := &fakeRepo{}
	svc := newTestService(repo)

	_, _, err := svc.Verify(uuid.New(), uuid.New(), nil)
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestPrescriptionCancelRequiresReason(t *testing.T) {
	for _, reason := range []string{"", "   ", "ab", "\n\t"} {
		rx := newRx(models.PrescriptionPrescribed)
		repo := &fakeRepo{saved: rx}
		svc := newTestService(repo)

		_, _, err := svc.Cancel(rx.ID, uuid.New(), reason, nil)
		if !errors.Is(err, ErrCancellationReasonRequired) {
			t.Fatalf("reason %q: expected ErrCancellationReasonRequired, got %v", reason, err)
		}
		if rx.Status != models.PrescriptionPrescribed {
			t.Fatal("a rejected cancellation must not change the status")
		}
	}
}

func TestPrescriptionCancelTrimsAndRecordsReason(t *testing.T) {
	rx := newRx(models.PrescriptionVerified)
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)
	pharmacist := uuid.New()

	p, duplicate, err := svc.Cancel(rx.ID, pharmacist, "  patient refused treatment  ", nil)
	if err != nil {
		t.Fatalf("cancel should succeed, got %v", err)
	}
	if duplicate {
		t.Fatal("first cancellation is not a duplicate")
	}
	if p.Status != models.PrescriptionCancelled {
		t.Fatalf("expected CANCELLED, got %s", p.Status)
	}
	if repo.lastReason != "patient refused treatment" {
		t.Fatalf("reason should be trimmed, got %q", repo.lastReason)
	}
	last := repo.history[len(repo.history)-1]
	if last.ToStatus != models.PrescriptionCancelled || last.Reason != "patient refused treatment" {
		t.Fatalf("history row should record the cancellation reason, got %+v", last)
	}
}

func TestPrescriptionCancelTruncatesOverlongReason(t *testing.T) {
	rx := newRx(models.PrescriptionVerified)
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)

	reason := strings.Repeat("x", CancellationReasonMaxLen+50)
	if _, _, err := svc.Cancel(rx.ID, uuid.New(), reason, nil); err != nil {
		t.Fatalf("cancel should succeed, got %v", err)
	}
	if len(repo.lastReason) != CancellationReasonMaxLen {
		t.Fatalf("reason should be truncated to %d chars, got %d", CancellationReasonMaxLen, len(repo.lastReason))
	}
}

func TestPrescriptionCancelIsIdempotent(t *testing.T) {
	rx := newRx(models.PrescriptionCancelled)
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)

	_, duplicate, err := svc.Cancel(rx.ID, uuid.New(), "duplicate request", nil)
	if err != nil {
		t.Fatalf("re-cancel should be an idempotent success, got %v", err)
	}
	if !duplicate {
		t.Fatal("re-cancel must be reported as duplicate")
	}
	if len(repo.history) != 0 {
		t.Fatal("an idempotent replay must not append history")
	}
}

func TestPrescriptionCancelRejectsFullyDispensed(t *testing.T) {
	rx := newRx(models.PrescriptionDispensed,
		models.PrescriptionItem{BaseModel: models.BaseModel{ID: uuid.New()}, Quantity: 10, DispensedQty: 10})
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)

	_, _, err := svc.Cancel(rx.ID, uuid.New(), "too late", nil)
	if !errors.Is(err, ErrFullyDispensed) {
		t.Fatalf("expected ErrFullyDispensed, got %v", err)
	}
	if rx.Status != models.PrescriptionDispensed {
		t.Fatal("status must not change when cancellation is refused")
	}
}

func TestPrescriptionCancelPartiallyDispensedAllowed(t *testing.T) {
	rx := newRx(models.PrescriptionPartiallyDispensed,
		models.PrescriptionItem{BaseModel: models.BaseModel{ID: uuid.New()}, Quantity: 10, DispensedQty: 4})
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)

	p, _, err := svc.Cancel(rx.ID, uuid.New(), "patient discharged early", nil)
	if err != nil {
		t.Fatalf("partial cancellation should succeed, got %v", err)
	}
	if p.Status != models.PrescriptionCancelled {
		t.Fatalf("expected CANCELLED, got %s", p.Status)
	}
	// Already-issued quantity must be preserved untouched.
	if p.Items[0].DispensedQty != 4 {
		t.Fatalf("dispensed quantity must be preserved, got %d", p.Items[0].DispensedQty)
	}
}

func TestPrescriptionCancelStalePartiallyDispensedIsRefused(t *testing.T) {
	// The cached status says PARTIALLY_DISPENSED but every line is now fully
	// issued; cancellation must still be refused.
	rx := newRx(models.PrescriptionPartiallyDispensed,
		models.PrescriptionItem{BaseModel: models.BaseModel{ID: uuid.New()}, Quantity: 10, DispensedQty: 10})
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)

	_, _, err := svc.Cancel(rx.ID, uuid.New(), "stale status", nil)
	if !errors.Is(err, ErrFullyDispensed) {
		t.Fatalf("expected ErrFullyDispensed, got %v", err)
	}
}

func TestPrescriptionStatusHistory(t *testing.T) {
	rx := newRx(models.PrescriptionPrescribed)
	repo := &fakeRepo{saved: rx}
	svc := newTestService(repo)
	actor := uuid.New()

	if _, _, err := svc.Verify(rx.ID, actor, nil); err != nil {
		t.Fatalf("verify failed: %v", err)
	}
	if _, _, err := svc.Cancel(rx.ID, actor, "prescriber withdrew the order", nil); err != nil {
		t.Fatalf("cancel failed: %v", err)
	}

	history, err := svc.StatusHistory(rx.ID, nil)
	if err != nil {
		t.Fatalf("history failed: %v", err)
	}
	if len(history) != 2 {
		t.Fatalf("expected 2 transitions, got %d", len(history))
	}
	if history[0].FromStatus != models.PrescriptionPrescribed || history[0].ToStatus != models.PrescriptionVerified {
		t.Fatalf("unexpected first transition: %+v", history[0])
	}
	if history[1].FromStatus != models.PrescriptionVerified || history[1].ToStatus != models.PrescriptionCancelled {
		t.Fatalf("unexpected second transition: %+v", history[1])
	}
	if history[1].Reason != "prescriber withdrew the order" {
		t.Fatalf("cancellation history must keep the reason, got %q", history[1].Reason)
	}
}

func TestPrescriptionUpdateStatusNotFound(t *testing.T) {
	repo := &fakeRepo{encounterExists: true}
	svc := newTestService(repo)

	_, err := svc.UpdateStatus(uuid.New(), models.PrescriptionDispensed, nil)
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}
