// Package prescriptions implements the doctor's medicine order workflow.
// Prescription status distinguishes what was prescribed vs what the
// pharmacy actually dispensed.
package prescriptions

import (
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// PrescriptionItemInput is a single medicine line in a prescription.
type PrescriptionItemInput struct {
	Medicine     string `json:"medicine" binding:"required"`
	Formulation  string `json:"formulation"`
	Dose         string `json:"dose"`
	Frequency    string `json:"frequency"`
	Duration     string `json:"duration"`
	Quantity     int    `json:"quantity"`
	Anupana      string `json:"anupana"`
	Route        string `json:"route"`
	Instructions string `json:"instructions"`
}

// CreatePrescriptionRequest is the payload for POST /encounters/{id}/prescriptions.
type CreatePrescriptionRequest struct {
	Notes string                  `json:"notes"`
	Items []PrescriptionItemInput `json:"items" binding:"required,min=1,dive"`
}

// CancelPrescriptionRequest is the payload for POST /prescriptions/{id}/cancel.
// The reason is mandatory; the service also trims and length-checks it.
type CancelPrescriptionRequest struct {
	Reason string `json:"reason" binding:"required,min=3,max=500"`
}

// UpdatePrescriptionStatusRequest is retained for the disabled legacy route.
type UpdatePrescriptionStatusRequest struct {
	Status string `json:"status" binding:"required,oneof=PRESCRIBED VERIFIED PARTIALLY_DISPENSED DISPENSED CANCELLED"`
}

// PrescriptionActionResponse wraps verify/cancel output. Duplicate=true means
// the requested state was already in place (an idempotent replay).
type PrescriptionActionResponse struct {
	Prescription PrescriptionResponse `json:"prescription"`
	Duplicate    bool                 `json:"duplicate"`
}

// PrescriptionItemResponse is the public shape of a prescription item.
type PrescriptionItemResponse struct {
	ID           string `json:"id"`
	Medicine     string `json:"medicine"`
	Formulation  string `json:"formulation"`
	Dose         string `json:"dose"`
	Frequency    string `json:"frequency"`
	Duration     string `json:"duration"`
	Quantity     int    `json:"quantity"`
	Anupana      string `json:"anupana"`
	Route        string `json:"route"`
	Instructions string `json:"instructions"`
	DispensedQty int    `json:"dispensed_qty"`
}

// PrescriptionStatusEvent is one immutable lifecycle transition.
type PrescriptionStatusEvent struct {
	ID            string `json:"id"`
	FromStatus    string `json:"from_status"`
	ToStatus      string `json:"to_status"`
	Reason        string `json:"reason"`
	ChangedByID   string `json:"changed_by_user_id"`
	ChangedByName string `json:"changed_by_name"`
	CreatedAt     string `json:"created_at"`
}

// PrescriptionResponse is the public shape of a prescription with its items.
type PrescriptionResponse struct {
	ID          string                     `json:"id"`
	EncounterID string                     `json:"encounter_id"`
	DoctorID    string                     `json:"doctor_id"`
	DoctorName  string                     `json:"doctor_name"`
	Status      string                     `json:"status"`
	Notes       string                     `json:"notes"`
	Items       []PrescriptionItemResponse `json:"items"`
	CreatedAt   string                     `json:"created_at"`

	VerifiedAt     string `json:"verified_at,omitempty"`
	VerifiedByID   string `json:"verified_by_user_id,omitempty"`
	VerifiedByName string `json:"verified_by_name,omitempty"`

	CancelledAt        string `json:"cancelled_at,omitempty"`
	CancelledByID      string `json:"cancelled_by_user_id,omitempty"`
	CancelledByName    string `json:"cancelled_by_name,omitempty"`
	CancellationReason string `json:"cancellation_reason,omitempty"`

	StatusHistory []PrescriptionStatusEvent `json:"status_history,omitempty"`
}

func toItemResponse(it *models.PrescriptionItem) PrescriptionItemResponse {
	return PrescriptionItemResponse{
		ID:           it.ID.String(),
		Medicine:     it.Medicine,
		Formulation:  it.Formulation,
		Dose:         it.Dose,
		Frequency:    it.Frequency,
		Duration:     it.Duration,
		Quantity:     it.Quantity,
		Anupana:      it.Anupana,
		Route:        it.Route,
		Instructions: it.Instructions,
		DispensedQty: it.DispensedQty,
	}
}

// formatTime renders an optional timestamp for the API ("" when unset).
func formatTime(t *time.Time) string {
	if t == nil || t.IsZero() {
		return ""
	}
	return t.Format(time.RFC3339)
}

func userName(u *models.User) string {
	if u == nil {
		return ""
	}
	return u.FullName
}

func toStatusEvents(history []models.PrescriptionStatusHistory) []PrescriptionStatusEvent {
	if len(history) == 0 {
		return nil
	}
	out := make([]PrescriptionStatusEvent, 0, len(history))
	for i := range history {
		h := &history[i]
		out = append(out, PrescriptionStatusEvent{
			ID:            h.ID.String(),
			FromStatus:    h.FromStatus,
			ToStatus:      h.ToStatus,
			Reason:        h.Reason,
			ChangedByID:   h.ChangedByUserID.String(),
			ChangedByName: h.ChangedBy.FullName,
			CreatedAt:     h.CreatedAt.Format(time.RFC3339),
		})
	}
	return out
}

func toResponse(p *models.Prescription) PrescriptionResponse {
	resp := PrescriptionResponse{
		ID:          p.ID.String(),
		EncounterID: p.EncounterID.String(),
		DoctorID:    p.DoctorID.String(),
		DoctorName:  p.Doctor.User.FullName,
		Status:      p.Status,
		Notes:       p.Notes,
		CreatedAt:   p.CreatedAt.Format(time.RFC3339),

		VerifiedAt:     formatTime(p.VerifiedAt),
		VerifiedByName: userName(p.VerifiedBy),

		CancelledAt:        formatTime(p.CancelledAt),
		CancelledByName:    userName(p.CancelledBy),
		CancellationReason: p.CancellationReason,

		StatusHistory: toStatusEvents(p.StatusHistory),
	}
	if p.VerifiedByUserID != nil {
		resp.VerifiedByID = p.VerifiedByUserID.String()
	}
	if p.CancelledByUserID != nil {
		resp.CancelledByID = p.CancelledByUserID.String()
	}
	for i := range p.Items {
		resp.Items = append(resp.Items, toItemResponse(&p.Items[i]))
	}
	return resp
}

// PrescriptionListItem is a lightweight row for the pharmacy dispensing
// queue with the patient's name and UHID to help identify the prescription.
type PrescriptionListItem struct {
	ID          string                     `json:"id"`
	EncounterID string                     `json:"encounter_id"`
	DoctorName  string                     `json:"doctor_name"`
	Status      string                     `json:"status"`
	Notes       string                     `json:"notes"`
	PatientName string                     `json:"patient_name"`
	PatientUHID string                     `json:"patient_uh_id"`
	PatientID   string                     `json:"patient_id"`
	Items       []PrescriptionItemResponse `json:"items"`
	CreatedAt   string                     `json:"created_at"`

	VerifiedAt         string `json:"verified_at,omitempty"`
	VerifiedByName     string `json:"verified_by_name,omitempty"`
	CancelledAt        string `json:"cancelled_at,omitempty"`
	CancelledByName    string `json:"cancelled_by_name,omitempty"`
	CancellationReason string `json:"cancellation_reason,omitempty"`
}

func toListItem(p *models.Prescription) PrescriptionListItem {
	resp := PrescriptionListItem{
		ID:          p.ID.String(),
		EncounterID: p.EncounterID.String(),
		DoctorName:  p.Doctor.User.FullName,
		Status:      p.Status,
		Notes:       p.Notes,
		CreatedAt:   p.CreatedAt.Format(time.RFC3339),

		VerifiedAt:         formatTime(p.VerifiedAt),
		VerifiedByName:     userName(p.VerifiedBy),
		CancelledAt:        formatTime(p.CancelledAt),
		CancelledByName:    userName(p.CancelledBy),
		CancellationReason: p.CancellationReason,
	}
	if p.Encounter.Patient.ID != uuid.Nil {
		resp.PatientName = p.Encounter.Patient.FullName
		resp.PatientUHID = p.Encounter.Patient.UHID
		resp.PatientID = p.Encounter.Patient.ID.String()
	}
	for i := range p.Items {
		resp.Items = append(resp.Items, toItemResponse(&p.Items[i]))
	}
	return resp
}
