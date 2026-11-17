package timeline

import (
	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// Service contains timeline business logic.
type Service interface {
	GetPatientTimeline(patientID uuid.UUID, scope *models.DataScope) (TimelineResponse, error)
}

type service struct {
	repo Repository
}

// NewService builds a Service.
func NewService(repo Repository) Service {
	return &service{repo: repo}
}

func (s *service) GetPatientTimeline(patientID uuid.UUID, scope *models.DataScope) (TimelineResponse, error) {
	patient, err := s.repo.FindPatient(patientID, scope)
	if err != nil {
		return TimelineResponse{}, err
	}
	encounters, err := s.repo.FindEncountersWithHistory(patientID)
	if err != nil {
		return TimelineResponse{}, err
	}
	plans, err := s.repo.FindTreatmentPlans(patientID)
	if err != nil {
		return TimelineResponse{}, err
	}
	admissions, err := s.repo.FindAdmissions(patientID)
	if err != nil {
		return TimelineResponse{}, err
	}
	orders, err := s.repo.FindLabOrders(patientID)
	if err != nil {
		return TimelineResponse{}, err
	}
	referrals, err := s.repo.FindReferrals(patientID)
	if err != nil {
		return TimelineResponse{}, err
	}
	medOrders, err := s.repo.FindMedicationOrders(patientID)
	if err != nil {
		return TimelineResponse{}, err
	}
	medAdmins, err := s.repo.FindMedicationAdministrations(patientID)
	if err != nil {
		return TimelineResponse{}, err
	}
	medDocs, err := s.repo.FindPrescriptionDocuments(patientID)
	if err != nil {
		return TimelineResponse{}, err
	}
	medIssues, err := s.repo.FindMedicationIssues(patientID)
	if err != nil {
		return TimelineResponse{}, err
	}
	return toResponse(patient, encounters, plans, admissions, orders, referrals, medOrders, medAdmins, medDocs, medIssues, scope), nil
}
