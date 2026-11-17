// Package ipdmed implements the IPD medication workflow: doctor medication
// orders with verification and versioning, handwritten prescription upload,
// and the nurse Medication Administration Record (MAR).
package ipdmed

import "github.com/google/uuid"

// MedicationOrderRequest is the payload for creating or modifying an order.
type MedicationOrderRequest struct {
	MedicineID       string   `json:"medicine_id" binding:"omitempty,uuid"`
	MedicineName     string   `json:"medicine_name" binding:"required,min=2,max=200"`
	Formulation      string   `json:"formulation" binding:"max=100"`
	Dosage           string   `json:"dosage" binding:"max=100"`
	DoseQuantity     float64  `json:"dose_quantity" binding:"omitempty,gte=0"`
	DoseUnit         string   `json:"dose_unit" binding:"max=30"`
	Route            string   `json:"route" binding:"max=50"`
	Frequency        string   `json:"frequency" binding:"max=100"`
	Duration         string   `json:"duration" binding:"max=100"`
	StartDate        string   `json:"start_date"`                                     // YYYY-MM-DD
	EndDate          string   `json:"end_date"`                                       // YYYY-MM-DD
	ScheduledTimes   []string `json:"scheduled_times" binding:"omitempty,dive,len=5"` // "08:00"
	Quantity         float64  `json:"quantity" binding:"required,gt=0"`
	Instructions     string   `json:"instructions"`
	Anupana          string   `json:"anupana" binding:"max=100"`
	IsPRN            bool     `json:"is_prn"`
	PRNIndication    string   `json:"prn_indication" binding:"max=255"`
	MaxDailyDose     string   `json:"max_daily_dose" binding:"max=100"`
	SourceDocumentID string   `json:"source_document_id" binding:"omitempty,uuid"`
}

// DiscontinueRequest carries the mandatory reason for stopping an order.
type DiscontinueRequest struct {
	Reason string `json:"reason" binding:"required,min=2,max=500"`
}

// CancelRequest carries the mandatory reason for cancelling an order.
type CancelRequest struct {
	Reason string `json:"reason" binding:"required,min=2,max=500"`
}

// MARRequest is the payload for recording one scheduled dose.
type MARRequest struct {
	OrderID          string  `json:"order_id" binding:"required,uuid"`
	ScheduledDate    string  `json:"scheduled_date" binding:"required,len=10"` // YYYY-MM-DD
	ScheduledSlot    string  `json:"scheduled_slot" binding:"required,max=10"` // "08:00" or "PRN"
	Status           string  `json:"status" binding:"required,oneof=GIVEN MISSED REFUSED HELD"`
	AdministeredAt   string  `json:"administered_at"` // RFC3339; defaults to now
	AdministeredDose string  `json:"administered_dose" binding:"max=100"`
	ConsumedQty      float64 `json:"consumed_qty" binding:"omitempty,gte=0"`
	Route            string  `json:"route" binding:"max=50"`
	Reason           string  `json:"reason" binding:"max=500"`
	Remarks          string  `json:"remarks" binding:"max=500"`
	NotifiedDoctor   bool    `json:"notified_doctor"`
	IdempotencyKey   string  `json:"idempotency_key" binding:"max=64"`
}

// MARSlot is one cell in the computed medication chart.
type MARSlot struct {
	ScheduledDate    string `json:"scheduled_date"`
	ScheduledSlot    string `json:"scheduled_slot"`
	Status           string `json:"status"` // PENDING / GIVEN / MISSED / REFUSED / HELD
	AdministrationID string `json:"administration_id,omitempty"`
	AdministeredAt   string `json:"administered_at,omitempty"`
	NurseName        string `json:"nurse_name,omitempty"`
	Reason           string `json:"reason,omitempty"`
}

// MAROrderRow is one order with its computed slots for a chart date.
type MAROrderRow struct {
	OrderID         string    `json:"order_id"`
	MedicineName    string    `json:"medicine_name"`
	Formulation     string    `json:"formulation"`
	Dosage          string    `json:"dosage"`
	Route           string    `json:"route"`
	Frequency       string    `json:"frequency"`
	Anupana         string    `json:"anupana"`
	Instructions    string    `json:"instructions"`
	IsPRN           bool      `json:"is_prn"`
	PRNIndication   string    `json:"prn_indication"`
	Status          string    `json:"status"`
	Version         int       `json:"version"`
	Quantity        float64   `json:"quantity"`
	IssuedQty       float64   `json:"issued_qty"`
	DoseQuantity    float64   `json:"dose_quantity"`
	DoseUnit        string    `json:"dose_unit"`
	AdministeredQty float64   `json:"administered_qty"`
	RemainingQty    float64   `json:"remaining_qty"`
	DoctorName      string    `json:"doctor_name"`
	VerifiedAt      string    `json:"verified_at,omitempty"`
	Slots           []MARSlot `json:"slots"`
}

// MedicationChartResponse is the nurse's chart for one admission on one date.
type MedicationChartResponse struct {
	AdmissionID string        `json:"admission_id"`
	AdmissionNo string        `json:"admission_no"`
	PatientName string        `json:"patient_name"`
	UHID        string        `json:"uh_id"`
	WardName    string        `json:"ward_name,omitempty"`
	BedNo       string        `json:"bed_no,omitempty"`
	ChartDate   string        `json:"chart_date"`
	Rows        []MAROrderRow `json:"rows"`
}

// MedicationHistoryResponse bundles the full order/issue/administration trail.
type MedicationHistoryResponse struct {
	Order           MedicationOrderResponse     `json:"order"`
	Versions        []OrderVersionResponse      `json:"versions"`
	Administrations []MARAdministrationResponse `json:"administrations"`
}

// MedicationOrderResponse is the public shape of an order.
type MedicationOrderResponse struct {
	ID                string   `json:"id"`
	AdmissionID       string   `json:"admission_id"`
	PatientID         string   `json:"patient_id"`
	PatientName       string   `json:"patient_name"`
	UHID              string   `json:"uhid"`
	DoctorID          string   `json:"doctor_id"`
	DoctorName        string   `json:"doctor_name"`
	MedicineID        string   `json:"medicine_id,omitempty"`
	MedicineName      string   `json:"medicine_name"`
	Formulation       string   `json:"formulation"`
	Dosage            string   `json:"dosage"`
	Route             string   `json:"route"`
	Frequency         string   `json:"frequency"`
	Duration          string   `json:"duration"`
	StartDate         string   `json:"start_date,omitempty"`
	EndDate           string   `json:"end_date,omitempty"`
	ScheduledTimes    []string `json:"scheduled_times"`
	Quantity          float64  `json:"quantity"`
	IssuedQty         float64  `json:"issued_qty"`
	DoseQuantity      float64  `json:"dose_quantity"`
	DoseUnit          string   `json:"dose_unit"`
	AdministeredQty   float64  `json:"administered_qty"`
	RemainingQty      float64  `json:"remaining_qty"`
	Instructions      string   `json:"instructions"`
	Anupana           string   `json:"anupana"`
	IsPRN             bool     `json:"is_prn"`
	PRNIndication     string   `json:"prn_indication"`
	MaxDailyDose      string   `json:"max_daily_dose"`
	Status            string   `json:"status"`
	Version           int      `json:"version"`
	VerifiedBy        string   `json:"verified_by,omitempty"`
	VerifiedAt        string   `json:"verified_at,omitempty"`
	DiscontinuedBy    string   `json:"discontinued_by,omitempty"`
	DiscontinuedAt    string   `json:"discontinued_at,omitempty"`
	DiscontinueReason string   `json:"discontinue_reason,omitempty"`
	CancelReason      string   `json:"cancel_reason,omitempty"`
	SourceDocumentID  string   `json:"source_document_id,omitempty"`
	CreatedBy         string   `json:"created_by"`
	CreatedAt         string   `json:"created_at"`
}

// OrderVersionResponse is one immutable snapshot of an order.
type OrderVersionResponse struct {
	ID           string `json:"id"`
	Version      int    `json:"version"`
	ChangeReason string `json:"change_reason"`
	ChangedBy    string `json:"changed_by"`
	CreatedAt    string `json:"created_at"`
}

// MARAdministrationResponse is one recorded administration event.
type MARAdministrationResponse struct {
	ID               string  `json:"id"`
	OrderID          string  `json:"order_id"`
	ScheduledDate    string  `json:"scheduled_date"`
	ScheduledSlot    string  `json:"scheduled_slot"`
	Status           string  `json:"status"`
	AdministeredAt   string  `json:"administered_at,omitempty"`
	AdministeredDose string  `json:"administered_dose"`
	ConsumedQty      float64 `json:"consumed_qty"`
	Route            string  `json:"route"`
	Reason           string  `json:"reason"`
	Remarks          string  `json:"remarks"`
	NotifiedDoctor   bool    `json:"notified_doctor"`
	NurseName        string  `json:"nurse_name"`
}

// PrescriptionDocumentResponse is the public shape of an uploaded document.
type PrescriptionDocumentResponse struct {
	ID                    string `json:"id"`
	PatientID             string `json:"patient_id"`
	AdmissionID           string `json:"admission_id"`
	DocType               string `json:"doc_type"`
	Notes                 string `json:"notes"`
	FileName              string `json:"file_name"`
	FileType              string `json:"file_type"`
	FileSize              int64  `json:"file_size"`
	UploadedBy            string `json:"uploaded_by"`
	UploadedAt            string `json:"uploaded_at"`
	TranscribedBy         string `json:"transcribed_by,omitempty"`
	TranscribedAt         string `json:"transcribed_at,omitempty"`
	TranscriptionNotes    string `json:"transcription_notes,omitempty"`
	VerificationStatus    string `json:"verification_status"`
	VerifiedBy            string `json:"verified_by,omitempty"`
	VerifiedAt            string `json:"verified_at,omitempty"`
	ClarificationRequired bool   `json:"clarification_required"`
	ClarificationNotes    string `json:"clarification_notes,omitempty"`
}

// TranscribeRequest records who transcribed a handwritten document.
type TranscribeRequest struct {
	Notes string `json:"notes" binding:"max=500"`
}

// ClarifyRequest asks the doctor to clarify an unclear handwritten order.
type ClarifyRequest struct {
	Notes string `json:"notes" binding:"required,min=2,max=500"`
}

// IssueSummary is the pharmacy-facing view of one order's issue state.
type IssueSummary struct {
	IssuedQty    float64 `json:"issued_qty"`
	RemainingQty float64 `json:"remaining_qty"`
}

func uuidString(u uuid.UUID) string {
	if u == uuid.Nil {
		return ""
	}
	return u.String()
}
