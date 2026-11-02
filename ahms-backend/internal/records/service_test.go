package records

import (
	"errors"
	"testing"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

type mockRepo struct {
	births       map[uuid.UUID]*models.BirthRecord
	deaths       map[uuid.UUID]*models.DeathRecord
	deathPatIDs  map[uuid.UUID]bool
	createBirthErr error
	createDeathErr error
}

func newMockRepo() *mockRepo {
	return &mockRepo{
		births:      make(map[uuid.UUID]*models.BirthRecord),
		deaths:      make(map[uuid.UUID]*models.DeathRecord),
		deathPatIDs: make(map[uuid.UUID]bool),
	}
}

func (m *mockRepo) CreateBirth(record *models.BirthRecord, registerNewborn bool) error {
	if m.createBirthErr != nil {
		return m.createBirthErr
	}
	if record.ID == uuid.Nil {
		record.ID = uuid.New()
	}
	record.CaseNumber = "BR-2026-0001"
	if registerNewborn {
		pID := uuid.New()
		record.NewbornPatientID = &pID
		record.NewbornUHID = "2026000001"
	}
	m.births[record.ID] = record
	return nil
}

func (m *mockRepo) ListBirths(filter BirthFilter, page, limit int) ([]models.BirthRecord, int64, error) {
	var list []models.BirthRecord
	for _, b := range m.births {
		list = append(list, *b)
	}
	return list, int64(len(list)), nil
}

func (m *mockRepo) GetBirthByID(id uuid.UUID) (*models.BirthRecord, error) {
	b, exists := m.births[id]
	if !exists {
		return nil, errors.New("not found")
	}
	return b, nil
}

func (m *mockRepo) UpdateBirth(record *models.BirthRecord) error {
	m.births[record.ID] = record
	return nil
}

func (m *mockRepo) DeleteBirth(id uuid.UUID) error {
	delete(m.births, id)
	return nil
}

func (m *mockRepo) CreateDeath(record *models.DeathRecord, autoDischargeIPD bool, currentUserID uuid.UUID) error {
	if m.createDeathErr != nil {
		return m.createDeathErr
	}
	if record.PatientID != nil && m.deathPatIDs[*record.PatientID] {
		return errors.New("a death record already exists for this patient")
	}
	if record.ID == uuid.Nil {
		record.ID = uuid.New()
	}
	record.CaseNumber = "DR-2026-0001"
	if record.PatientID != nil {
		m.deathPatIDs[*record.PatientID] = true
	}
	m.deaths[record.ID] = record
	return nil
}

func (m *mockRepo) ListDeaths(filter DeathFilter, page, limit int) ([]models.DeathRecord, int64, error) {
	var list []models.DeathRecord
	for _, d := range m.deaths {
		list = append(list, *d)
	}
	return list, int64(len(list)), nil
}

func (m *mockRepo) GetDeathByID(id uuid.UUID) (*models.DeathRecord, error) {
	d, exists := m.deaths[id]
	if !exists {
		return nil, errors.New("not found")
	}
	return d, nil
}

func (m *mockRepo) UpdateDeath(record *models.DeathRecord) error {
	m.deaths[record.ID] = record
	return nil
}

func (m *mockRepo) DeleteDeath(id uuid.UUID) error {
	delete(m.deaths, id)
	return nil
}

func (m *mockRepo) GetMotherActiveAdmission(patientID uuid.UUID) (*models.Admission, error) {
	return nil, nil
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

func TestCreateBirthValidation(t *testing.T) {
	repo := newMockRepo()
	svc := NewService(repo, nil)
	userID := uuid.New()

	// Missing mother name
	_, err := svc.CreateBirth(CreateBirthInput{
		Gender:        "MALE",
		BirthDate:     time.Now().Format("2006-01-02"),
		BirthTime:     "10:00 AM",
		ContactMobile: "9876543210",
	}, userID)
	if err == nil {
		t.Fatalf("expected error for missing mother name, got nil")
	}

	// Missing contact mobile
	_, err = svc.CreateBirth(CreateBirthInput{
		MotherName: "Sunita Verma",
		Gender:     "FEMALE",
		BirthDate:  time.Now().Format("2006-01-02"),
		BirthTime:  "11:00 AM",
	}, userID)
	if err == nil {
		t.Fatalf("expected error for missing contact mobile, got nil")
	}

	// Valid birth record creation with newborn registration
	record, err := svc.CreateBirth(CreateBirthInput{
		MotherName:      "Sunita Verma",
		FatherName:      "Ramesh Verma",
		Gender:          "FEMALE",
		BirthDate:       time.Now().Format("2006-01-02"),
		BirthTime:       "11:30 AM",
		BirthWeightKg:   3.2,
		DeliveryType:    "NORMAL",
		ContactMobile:   "9876543210",
		DoctorName:      "Dr. Diksha Singh",
		RegisterNewborn: true,
	}, userID)
	if err != nil {
		t.Fatalf("unexpected error creating birth record: %v", err)
	}

	if record.CaseNumber != "BR-2026-0001" {
		t.Errorf("expected CaseNumber BR-2026-0001, got %s", record.CaseNumber)
	}
	if record.NewbornPatientID == nil {
		t.Errorf("expected NewbornPatientID to be populated")
	}
	if record.NewbornUHID != "2026000001" {
		t.Errorf("expected NewbornUHID 2026000001, got %s", record.NewbornUHID)
	}
}

func TestCreateDeathDuplicatePrevention(t *testing.T) {
	repo := newMockRepo()
	svc := NewService(repo, nil)
	userID := uuid.New()
	patientID := uuid.New().String()

	input := CreateDeathInput{
		PatientID:           &patientID,
		PatientName:         "Ram Lal",
		Gender:              "MALE",
		Age:                 68,
		DeathDate:           time.Now().Format("2006-01-02"),
		DeathTime:           "03:45 PM",
		CauseOfDeathPrimary: "Cardiorespiratory Arrest",
		DoctorName:          "Dr. Hiraman Das Banjare",
		GuardianName:        "Suresh Lal",
		GuardianRelation:    "Son",
		ContactMobile:       "9876543211",
	}

	// First creation should succeed
	rec1, err := svc.CreateDeath(input, userID)
	if err != nil {
		t.Fatalf("failed to create first death record: %v", err)
	}
	if rec1.CaseNumber != "DR-2026-0001" {
		t.Errorf("expected CaseNumber DR-2026-0001, got %s", rec1.CaseNumber)
	}

	// Second creation for same patient must fail
	_, err = svc.CreateDeath(input, userID)
	if err == nil {
		t.Fatalf("expected duplicate death record error, got nil")
	}
}

