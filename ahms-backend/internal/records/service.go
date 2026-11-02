package records

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// CreateBirthInput defines payload for creating a birth record.
type CreateBirthInput struct {
	ChildName         string   `json:"child_name"`
	Gender            string   `json:"gender" binding:"required"`
	BirthDate         string   `json:"birth_date" binding:"required"` // YYYY-MM-DD
	BirthTime         string   `json:"birth_time" binding:"required"`
	BirthWeightKg     float64  `json:"birth_weight_kg"`
	BloodGroup        string   `json:"blood_group"`
	DeliveryType      string   `json:"delivery_type"`
	MotherPatientID   *string  `json:"mother_patient_id"`
	MotherAdmissionID *string  `json:"mother_admission_id"`
	MotherName        string   `json:"mother_name" binding:"required"`
	MotherUHID        string   `json:"mother_uhid"`
	MotherAge         int      `json:"mother_age"`
	FatherName        string   `json:"father_name"`
	ContactMobile     string   `json:"contact_mobile" binding:"required"`
	Address           string   `json:"address"`
	DoctorID          *string  `json:"doctor_id"`
	DoctorName        string   `json:"doctor_name"`
	DeliveryNotes     string   `json:"delivery_notes"`
	Complications     string   `json:"complications"`
	RegisterNewborn   bool     `json:"register_newborn"`
}

// UpdateBirthInput defines payload for updating a birth record.
type UpdateBirthInput struct {
	ChildName     string  `json:"child_name"`
	Gender        string  `json:"gender"`
	BirthWeightKg float64 `json:"birth_weight_kg"`
	BloodGroup    string  `json:"blood_group"`
	DeliveryType  string  `json:"delivery_type"`
	FatherName    string  `json:"father_name"`
	ContactMobile string  `json:"contact_mobile"`
	Address       string  `json:"address"`
	DoctorID      *string `json:"doctor_id"`
	DoctorName    string  `json:"doctor_name"`
	DeliveryNotes string  `json:"delivery_notes"`
	Complications string  `json:"complications"`
	Status        string  `json:"status"`
}

// CreateDeathInput defines payload for creating a death record.
type CreateDeathInput struct {
	PatientID             *string `json:"patient_id"`
	PatientUHID           string  `json:"patient_uhid"`
	PatientName           string  `json:"patient_name" binding:"required"`
	Gender                string  `json:"gender" binding:"required"`
	Age                   int     `json:"age"`
	AdmissionID           *string `json:"admission_id"`
	DeathDate             string  `json:"death_date" binding:"required"` // YYYY-MM-DD
	DeathTime             string  `json:"death_time" binding:"required"`
	PlaceOfDeath          string  `json:"place_of_death"`
	CauseOfDeathPrimary   string  `json:"cause_of_death_primary" binding:"required"`
	CauseOfDeathSecondary string  `json:"cause_of_death_secondary"`
	IsAutopsyRequested    bool    `json:"is_autopsy_requested"`
	DoctorID              *string `json:"doctor_id"`
	DoctorName            string  `json:"doctor_name" binding:"required"`
	GuardianName          string  `json:"guardian_name" binding:"required"`
	GuardianRelation      string  `json:"guardian_relation" binding:"required"`
	ContactMobile         string  `json:"contact_mobile" binding:"required"`
	Address               string  `json:"address"`
	Notes                 string  `json:"notes"`
	AutoDischargeIPD      bool    `json:"auto_discharge_ipd"`
}

// UpdateDeathInput defines payload for updating a death record.
type UpdateDeathInput struct {
	CauseOfDeathPrimary   string  `json:"cause_of_death_primary"`
	CauseOfDeathSecondary string  `json:"cause_of_death_secondary"`
	IsAutopsyRequested    bool    `json:"is_autopsy_requested"`
	DoctorID              *string `json:"doctor_id"`
	DoctorName            string  `json:"doctor_name"`
	GuardianName          string  `json:"guardian_name"`
	GuardianRelation      string  `json:"guardian_relation"`
	ContactMobile         string  `json:"contact_mobile"`
	Address               string  `json:"address"`
	Notes                 string  `json:"notes"`
	Status                string  `json:"status"`
}

// Service handles business logic for vital records.
type Service interface {
	CreateBirth(input CreateBirthInput, currentUserID uuid.UUID) (*models.BirthRecord, error)
	ListBirths(filter BirthFilter, page, limit int) ([]models.BirthRecord, int64, error)
	GetBirthByID(id uuid.UUID) (*models.BirthRecord, error)
	UpdateBirth(id uuid.UUID, input UpdateBirthInput) (*models.BirthRecord, error)
	DeleteBirth(id uuid.UUID) error

	CreateDeath(input CreateDeathInput, currentUserID uuid.UUID) (*models.DeathRecord, error)
	ListDeaths(filter DeathFilter, page, limit int) ([]models.DeathRecord, int64, error)
	GetDeathByID(id uuid.UUID) (*models.DeathRecord, error)
	UpdateDeath(id uuid.UUID, input UpdateDeathInput) (*models.DeathRecord, error)
	DeleteDeath(id uuid.UUID) error
}

type service struct {
	repo Repository
	db   *gorm.DB
}

// NewService creates a vital records service.
func NewService(repo Repository, db *gorm.DB) Service {
	return &service{repo: repo, db: db}
}

func (s *service) CreateBirth(input CreateBirthInput, currentUserID uuid.UUID) (*models.BirthRecord, error) {
	if strings.TrimSpace(input.MotherName) == "" {
		return nil, errors.New("mother name is required")
	}
	if strings.TrimSpace(input.ContactMobile) == "" {
		return nil, errors.New("contact mobile is required")
	}

	bDate, err := time.Parse("2006-01-02", input.BirthDate)
	if err != nil {
		return nil, fmt.Errorf("invalid birth_date format (expected YYYY-MM-DD): %w", err)
	}

	record := models.BirthRecord{
		ChildName:       strings.TrimSpace(input.ChildName),
		Gender:          strings.ToUpper(strings.TrimSpace(input.Gender)),
		BirthDate:       bDate,
		BirthTime:       strings.TrimSpace(input.BirthTime),
		BirthWeightKg:   input.BirthWeightKg,
		BloodGroup:      strings.TrimSpace(input.BloodGroup),
		DeliveryType:    strings.ToUpper(strings.TrimSpace(input.DeliveryType)),
		MotherName:      strings.TrimSpace(input.MotherName),
		MotherUHID:      strings.TrimSpace(input.MotherUHID),
		MotherAge:       input.MotherAge,
		FatherName:      strings.TrimSpace(input.FatherName),
		ContactMobile:   strings.TrimSpace(input.ContactMobile),
		Address:         strings.TrimSpace(input.Address),
		DoctorName:      strings.TrimSpace(input.DoctorName),
		DeliveryNotes:   strings.TrimSpace(input.DeliveryNotes),
		Complications:   strings.TrimSpace(input.Complications),
		Status:          models.RecordStatusRegistered,
		CreatedByUserID: currentUserID,
	}

	if record.DeliveryType == "" {
		record.DeliveryType = models.DeliveryTypeNormal
	}

	if input.MotherPatientID != nil && *input.MotherPatientID != "" {
		mID, err := uuid.Parse(*input.MotherPatientID)
		if err == nil {
			record.MotherPatientID = &mID
			// Preload active admission if not manually passed
			if input.MotherAdmissionID == nil || *input.MotherAdmissionID == "" {
				if activeAdm, admErr := s.repo.GetMotherActiveAdmission(mID); admErr == nil && activeAdm != nil {
					record.MotherAdmissionID = &activeAdm.ID
				}
			}
		}
	}

	if input.MotherAdmissionID != nil && *input.MotherAdmissionID != "" {
		admID, err := uuid.Parse(*input.MotherAdmissionID)
		if err == nil {
			record.MotherAdmissionID = &admID
		}
	}

	if input.DoctorID != nil && *input.DoctorID != "" {
		docID, err := uuid.Parse(*input.DoctorID)
		if err == nil {
			record.DoctorID = &docID
		}
	}

	if err := s.repo.CreateBirth(&record, input.RegisterNewborn); err != nil {
		return nil, err
	}

	return s.repo.GetBirthByID(record.ID)
}

func (s *service) ListBirths(filter BirthFilter, page, limit int) ([]models.BirthRecord, int64, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}
	return s.repo.ListBirths(filter, page, limit)
}

func (s *service) GetBirthByID(id uuid.UUID) (*models.BirthRecord, error) {
	return s.repo.GetBirthByID(id)
}

func (s *service) UpdateBirth(id uuid.UUID, input UpdateBirthInput) (*models.BirthRecord, error) {
	record, err := s.repo.GetBirthByID(id)
	if err != nil {
		return nil, err
	}

	if input.ChildName != "" {
		record.ChildName = strings.TrimSpace(input.ChildName)
	}
	if input.Gender != "" {
		record.Gender = strings.ToUpper(strings.TrimSpace(input.Gender))
	}
	if input.BirthWeightKg > 0 {
		record.BirthWeightKg = input.BirthWeightKg
	}
	if input.BloodGroup != "" {
		record.BloodGroup = strings.TrimSpace(input.BloodGroup)
	}
	if input.DeliveryType != "" {
		record.DeliveryType = strings.ToUpper(strings.TrimSpace(input.DeliveryType))
	}
	if input.FatherName != "" {
		record.FatherName = strings.TrimSpace(input.FatherName)
	}
	if input.ContactMobile != "" {
		record.ContactMobile = strings.TrimSpace(input.ContactMobile)
	}
	if input.Address != "" {
		record.Address = strings.TrimSpace(input.Address)
	}
	if input.DoctorName != "" {
		record.DoctorName = strings.TrimSpace(input.DoctorName)
	}
	if input.DeliveryNotes != "" {
		record.DeliveryNotes = strings.TrimSpace(input.DeliveryNotes)
	}
	if input.Complications != "" {
		record.Complications = strings.TrimSpace(input.Complications)
	}
	if input.Status != "" {
		record.Status = strings.TrimSpace(input.Status)
	}
	if input.DoctorID != nil {
		if *input.DoctorID == "" {
			record.DoctorID = nil
		} else if docID, err := uuid.Parse(*input.DoctorID); err == nil {
			record.DoctorID = &docID
		}
	}

	if err := s.repo.UpdateBirth(record); err != nil {
		return nil, err
	}
	return s.repo.GetBirthByID(id)
}

func (s *service) DeleteBirth(id uuid.UUID) error {
	return s.repo.DeleteBirth(id)
}

func (s *service) CreateDeath(input CreateDeathInput, currentUserID uuid.UUID) (*models.DeathRecord, error) {
	if strings.TrimSpace(input.PatientName) == "" {
		return nil, errors.New("patient name is required")
	}
	if strings.TrimSpace(input.CauseOfDeathPrimary) == "" {
		return nil, errors.New("primary cause of death is required")
	}
	if strings.TrimSpace(input.DoctorName) == "" {
		return nil, errors.New("certifying doctor name is required")
	}

	dDate, err := time.Parse("2006-01-02", input.DeathDate)
	if err != nil {
		return nil, fmt.Errorf("invalid death_date format (expected YYYY-MM-DD): %w", err)
	}

	record := models.DeathRecord{
		PatientName:           strings.TrimSpace(input.PatientName),
		PatientUHID:           strings.TrimSpace(input.PatientUHID),
		Gender:                strings.ToUpper(strings.TrimSpace(input.Gender)),
		Age:                   input.Age,
		DeathDate:             dDate,
		DeathTime:             strings.TrimSpace(input.DeathTime),
		PlaceOfDeath:          strings.TrimSpace(input.PlaceOfDeath),
		CauseOfDeathPrimary:   strings.TrimSpace(input.CauseOfDeathPrimary),
		CauseOfDeathSecondary: strings.TrimSpace(input.CauseOfDeathSecondary),
		IsAutopsyRequested:    input.IsAutopsyRequested,
		DoctorName:            strings.TrimSpace(input.DoctorName),
		GuardianName:          strings.TrimSpace(input.GuardianName),
		GuardianRelation:      strings.TrimSpace(input.GuardianRelation),
		ContactMobile:         strings.TrimSpace(input.ContactMobile),
		Address:               strings.TrimSpace(input.Address),
		Notes:                 strings.TrimSpace(input.Notes),
		Status:                models.RecordStatusCertified,
		CreatedByUserID:       currentUserID,
	}

	if record.PlaceOfDeath == "" {
		record.PlaceOfDeath = "IPD_WARD"
	}

	if input.PatientID != nil && *input.PatientID != "" {
		pID, err := uuid.Parse(*input.PatientID)
		if err == nil {
			record.PatientID = &pID
		}
	}

	if input.AdmissionID != nil && *input.AdmissionID != "" {
		admID, err := uuid.Parse(*input.AdmissionID)
		if err == nil {
			record.AdmissionID = &admID
		}
	}

	if input.DoctorID != nil && *input.DoctorID != "" {
		docID, err := uuid.Parse(*input.DoctorID)
		if err == nil {
			record.DoctorID = &docID
		}
	}

	if err := s.repo.CreateDeath(&record, input.AutoDischargeIPD, currentUserID); err != nil {
		return nil, err
	}

	return s.repo.GetDeathByID(record.ID)
}

func (s *service) ListDeaths(filter DeathFilter, page, limit int) ([]models.DeathRecord, int64, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}
	return s.repo.ListDeaths(filter, page, limit)
}

func (s *service) GetDeathByID(id uuid.UUID) (*models.DeathRecord, error) {
	return s.repo.GetDeathByID(id)
}

func (s *service) UpdateDeath(id uuid.UUID, input UpdateDeathInput) (*models.DeathRecord, error) {
	record, err := s.repo.GetDeathByID(id)
	if err != nil {
		return nil, err
	}

	if input.CauseOfDeathPrimary != "" {
		record.CauseOfDeathPrimary = strings.TrimSpace(input.CauseOfDeathPrimary)
	}
	if input.CauseOfDeathSecondary != "" {
		record.CauseOfDeathSecondary = strings.TrimSpace(input.CauseOfDeathSecondary)
	}
	record.IsAutopsyRequested = input.IsAutopsyRequested
	if input.DoctorName != "" {
		record.DoctorName = strings.TrimSpace(input.DoctorName)
	}
	if input.GuardianName != "" {
		record.GuardianName = strings.TrimSpace(input.GuardianName)
	}
	if input.GuardianRelation != "" {
		record.GuardianRelation = strings.TrimSpace(input.GuardianRelation)
	}
	if input.ContactMobile != "" {
		record.ContactMobile = strings.TrimSpace(input.ContactMobile)
	}
	if input.Address != "" {
		record.Address = strings.TrimSpace(input.Address)
	}
	if input.Notes != "" {
		record.Notes = strings.TrimSpace(input.Notes)
	}
	if input.Status != "" {
		record.Status = strings.TrimSpace(input.Status)
	}
	if input.DoctorID != nil {
		if *input.DoctorID == "" {
			record.DoctorID = nil
		} else if docID, err := uuid.Parse(*input.DoctorID); err == nil {
			record.DoctorID = &docID
		}
	}

	if err := s.repo.UpdateDeath(record); err != nil {
		return nil, err
	}
	return s.repo.GetDeathByID(id)
}

func (s *service) DeleteDeath(id uuid.UUID) error {
	return s.repo.DeleteDeath(id)
}

