package prescriptions

import (
	"strings"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// CancellationReasonMaxLen keeps the audit text bounded.
const CancellationReasonMaxLen = 500

// Service contains prescription business logic.
type Service interface {
	Create(encounterID uuid.UUID, req CreatePrescriptionRequest, doctorUserID uuid.UUID, scope *models.DataScope) (*models.Prescription, error)
	GetByEncounterID(encounterID uuid.UUID, scope *models.DataScope) (*models.Prescription, error)
	GetByID(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error)
	GetByIDForPrint(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error)
	List(in ListInput, scope *models.DataScope) ([]models.Prescription, error)
	Verify(id uuid.UUID, userID uuid.UUID, scope *models.DataScope) (*models.Prescription, bool, error)
	Cancel(id uuid.UUID, userID uuid.UUID, reason string, scope *models.DataScope) (*models.Prescription, bool, error)
	StatusHistory(id uuid.UUID, scope *models.DataScope) ([]models.PrescriptionStatusHistory, error)

	// Deprecated: status changes go through Verify, Cancel and dispensing.
	UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Prescription, error)
}

type service struct {
	repo Repository
}

// NewService builds a Service.
func NewService(repo Repository) Service {
	return &service{repo: repo}
}

func (s *service) Create(encounterID uuid.UUID, req CreatePrescriptionRequest, doctorUserID uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	encounter, err := s.repo.FindEncounterByID(encounterID, scope)
	if err != nil {
		return nil, err
	}

	p := &models.Prescription{
		EncounterID: encounterID,
		DoctorID:    encounter.DoctorID,
		Status:      models.PrescriptionPrescribed,
		Notes:       req.Notes,
	}

	items := make([]models.PrescriptionItem, 0, len(req.Items))
	for _, in := range req.Items {
		items = append(items, models.PrescriptionItem{
			Medicine:     in.Medicine,
			Formulation:  in.Formulation,
			Dose:         in.Dose,
			Frequency:    in.Frequency,
			Duration:     in.Duration,
			Quantity:     in.Quantity,
			Anupana:      in.Anupana,
			Route:        in.Route,
			Instructions: in.Instructions,
		})
	}

	if err := s.repo.CreateWithItems(p, items, doctorUserID); err != nil {
		return nil, err
	}
	return s.repo.FindByID(p.ID, scope)
}

func (s *service) GetByEncounterID(encounterID uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	return s.repo.FindByEncounterID(encounterID, scope)
}

func (s *service) GetByID(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	return s.repo.FindByID(id, scope)
}

func (s *service) GetByIDForPrint(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	return s.repo.FindByIDForPrint(id, scope)
}

func (s *service) List(in ListInput, scope *models.DataScope) ([]models.Prescription, error) {
	return s.repo.List(in, scope)
}

// Verify marks a PRESCRIBED prescription as clinically verified by the
// pharmacy. Re-verifying returns the record with duplicate=true.
func (s *service) Verify(id uuid.UUID, userID uuid.UUID, scope *models.DataScope) (*models.Prescription, bool, error) {
	return s.repo.Verify(id, userID, scope)
}

// Cancel stops a prescription from being dispensed further. A reason of at
// least 3 characters is mandatory and is stored on the prescription and in the
// immutable history trail. Already dispensed lines are left untouched.
func (s *service) Cancel(id uuid.UUID, userID uuid.UUID, reason string, scope *models.DataScope) (*models.Prescription, bool, error) {
	reason = strings.TrimSpace(reason)
	if len(reason) < 3 {
		return nil, false, ErrCancellationReasonRequired
	}
	if len(reason) > CancellationReasonMaxLen {
		reason = reason[:CancellationReasonMaxLen]
	}
	return s.repo.Cancel(id, userID, reason, scope)
}

func (s *service) StatusHistory(id uuid.UUID, scope *models.DataScope) ([]models.PrescriptionStatusHistory, error) {
	return s.repo.ListStatusHistory(id, scope)
}

// UpdateStatus is retained for backwards compatibility; the HTTP route is
// disabled so lifecycle changes always pass through the state machine.
//
// Deprecated: use Verify/Cancel and the dispensing workflow.
func (s *service) UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Prescription, error) {
	return s.repo.UpdateStatus(id, status, scope)
}
