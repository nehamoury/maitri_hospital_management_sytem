package models

import (
	"time"

	"github.com/google/uuid"
)

// IPD medication order lifecycle. A doctor writes a structured order against an
// admission; it must be verified (clinical sign-off) before the pharmacy may
// issue it or a nurse may administer it. Every change to an active order is
// preserved as a new version so the clinical instruction history is never
// overwritten.
const (
	MedOrderDraft               = "DRAFT"
	MedOrderPendingVerification = "PENDING_VERIFICATION"
	MedOrderActive              = "ACTIVE"
	MedOrderPartiallyIssued     = "PARTIALLY_ISSUED"
	MedOrderIssued              = "ISSUED"
	MedOrderOnHold              = "ON_HOLD"
	MedOrderDiscontinued        = "DISCONTINUED"
	MedOrderCancelled           = "CANCELLED"
	MedOrderCompleted           = "COMPLETED"
)

// ValidMedOrderStatuses is the allow-list used for request validation.
var ValidMedOrderStatuses = map[string]bool{
	MedOrderDraft:               true,
	MedOrderPendingVerification: true,
	MedOrderActive:              true,
	MedOrderPartiallyIssued:     true,
	MedOrderIssued:              true,
	MedOrderOnHold:              true,
	MedOrderDiscontinued:        true,
	MedOrderCancelled:           true,
	MedOrderCompleted:           true,
}

// MAR (Medication Administration Record) outcomes for one scheduled dose.
const (
	MARGiven   = "GIVEN"
	MARMISSED  = "MISSED"
	MARRefused = "REFUSED"
	MARHeld    = "HELD"
)

// ValidMARStatuses is the allow-list for administration outcomes.
var ValidMARStatuses = map[string]bool{
	MARGiven:   true,
	MARMISSED:  true,
	MARRefused: true,
	MARHeld:    true,
}

// IPD medication issue statuses.
const (
	MedIssueCompleted = "COMPLETED"
	MedIssueReversed  = "REVERSED"
)

// Handwritten prescription document verification states.
const (
	RxDocPending  = "PENDING"
	RxDocVerified = "VERIFIED"
	RxDocRejected = "REJECTED"
)

// ValidRxDocStatuses is the allow-list for prescription-document states.
var ValidRxDocStatuses = map[string]bool{
	RxDocPending:  true,
	RxDocVerified: true,
	RxDocRejected: true,
}

// IPDMedicationOrder is a doctor's structured medicine order for one IPD
// admission. It is the clinical source of truth: the pharmacy issues against
// it and the nurse administers against it, but neither may change the
// prescribed medicine, dose or schedule.
type IPDMedicationOrder struct {
	BaseModel
	AdmissionID uuid.UUID `gorm:"type:uuid;not null;index" json:"admission_id"`
	Admission   Admission `gorm:"foreignKey:AdmissionID" json:"admission,omitempty"`
	PatientID   uuid.UUID `gorm:"type:uuid;not null;index" json:"patient_id"`
	Patient     Patient   `gorm:"foreignKey:PatientID" json:"patient,omitempty"`
	DoctorID    uuid.UUID `gorm:"type:uuid;not null;index" json:"doctor_id"`
	Doctor      Doctor    `gorm:"foreignKey:DoctorID" json:"doctor,omitempty"`

	MedicineID           *uuid.UUID `gorm:"type:uuid;index" json:"medicine_id,omitempty"`
	Medicine             Medicine   `gorm:"foreignKey:MedicineID" json:"medicine,omitempty"`
	MedicineNameSnapshot string     `gorm:"type:varchar(200);not null" json:"medicine_name_snapshot"`

	Formulation string `gorm:"type:varchar(100)" json:"formulation"`
	Dosage      string `gorm:"type:varchar(100)" json:"dosage"`
	// DoseQuantity is the amount of medicine consumed by one administration
	// (e.g. 2 tablets, 5 ml). DoseUnit is the unit of that quantity. These
	// are kept separate from the free-text Dosage so consumption can be
	// calculated without parsing clinical text.
	DoseQuantity    float64    `gorm:"not null;default:1" json:"dose_quantity"`
	DoseUnit        string     `gorm:"type:varchar(30)" json:"dose_unit"`
	AdministeredQty float64    `gorm:"not null;default:0" json:"administered_qty"`
	Route           string     `gorm:"type:varchar(50)" json:"route"`
	Frequency       string     `gorm:"type:varchar(100)" json:"frequency"`
	Duration        string     `gorm:"type:varchar(100)" json:"duration"`
	StartDate       *time.Time `gorm:"type:date" json:"start_date,omitempty"`
	EndDate         *time.Time `gorm:"type:date" json:"end_date,omitempty"`

	// ScheduledTimes holds the daily administration times (e.g. ["08:00",
	// "14:00", "20:00"]) as a jsonb array. The MAR chart is computed from
	// these values; only actual administration events become rows.
	ScheduledTimes JSONList `gorm:"type:jsonb" json:"scheduled_times"`

	Quantity     float64 `gorm:"not null;default:0" json:"quantity"`
	Instructions string  `gorm:"type:text" json:"instructions"`
	Anupana      string  `gorm:"type:varchar(100)" json:"anupana"`

	IsPRN         bool   `gorm:"not null;default:false" json:"is_prn"`
	PRNIndication string `gorm:"type:varchar(255)" json:"prn_indication"`
	MaxDailyDose  string `gorm:"type:varchar(100)" json:"max_daily_dose"`

	Status    string  `gorm:"type:varchar(30);not null;default:'PENDING_VERIFICATION'" json:"status"`
	Version   int     `gorm:"not null;default:1" json:"version"`
	IssuedQty float64 `gorm:"not null;default:0" json:"issued_qty"` // running total, updated inside the issue transaction

	VerifiedByUserID *uuid.UUID `gorm:"type:uuid;index" json:"verified_by_user_id,omitempty"`
	VerifiedBy       *User      `gorm:"foreignKey:VerifiedByUserID" json:"verified_by,omitempty"`
	VerifiedAt       *time.Time `json:"verified_at,omitempty"`

	DiscontinuedByUserID *uuid.UUID `gorm:"type:uuid" json:"discontinued_by_user_id,omitempty"`
	DiscontinuedBy       *User      `gorm:"foreignKey:DiscontinuedByUserID" json:"discontinued_by,omitempty"`
	DiscontinuedAt       *time.Time `json:"discontinued_at,omitempty"`
	DiscontinueReason    string     `gorm:"type:text" json:"discontinue_reason"`

	CancelledByUserID *uuid.UUID `gorm:"type:uuid" json:"cancelled_by_user_id,omitempty"`
	CancelledBy       *User      `gorm:"foreignKey:CancelledByUserID" json:"cancelled_by,omitempty"`
	CancelReason      string     `gorm:"type:text" json:"cancel_reason"`

	// SourceDocumentID links an order transcribed from a handwritten
	// prescription document back to the original uploaded file.
	SourceDocumentID *uuid.UUID `gorm:"type:uuid;index" json:"source_document_id,omitempty"`

	CreatedByUserID uuid.UUID `gorm:"type:uuid;not null" json:"created_by_user_id"`
	CreatedBy       User      `gorm:"foreignKey:CreatedByUserID" json:"created_by,omitempty"`
}

func (IPDMedicationOrder) TableName() string {
	return "ipd_medication_orders"
}

// IPDMedicationOrderVersion is an immutable snapshot of an order at a point in
// time. Modifying an active order writes the previous state as a new version
// row instead of overwriting the clinical instruction.
type IPDMedicationOrderVersion struct {
	BaseModel
	OrderID      uuid.UUID          `gorm:"type:uuid;not null;index" json:"order_id"`
	Order        IPDMedicationOrder `gorm:"foreignKey:OrderID" json:"-"`
	Version      int                `gorm:"not null" json:"version"`
	Snapshot     JSONB              `gorm:"type:jsonb" json:"snapshot"`
	ChangeReason string             `gorm:"type:text" json:"change_reason"`

	ChangedByUserID uuid.UUID `gorm:"type:uuid;not null" json:"changed_by_user_id"`
	ChangedBy       User      `gorm:"foreignKey:ChangedByUserID" json:"changed_by,omitempty"`
}

func (IPDMedicationOrderVersion) TableName() string {
	return "ipd_medication_order_versions"
}

// IPDMedicationIssue is one finalized pharmacy issue against a verified order.
// Stock is deducted and the IPD bill is generated only when this transaction
// commits; the idempotency key makes a retried submit safe.
type IPDMedicationIssue struct {
	BaseModel
	IssueNo string `gorm:"type:varchar(30);uniqueIndex;not null" json:"issue_no"`

	OrderID     uuid.UUID          `gorm:"type:uuid;not null;index" json:"order_id"`
	Order       IPDMedicationOrder `gorm:"foreignKey:OrderID" json:"order,omitempty"`
	AdmissionID uuid.UUID          `gorm:"type:uuid;not null;index" json:"admission_id"`
	PatientID   uuid.UUID          `gorm:"type:uuid;not null;index" json:"patient_id"`

	BillID *uuid.UUID `gorm:"type:uuid;index" json:"bill_id,omitempty"`
	Bill   Bill       `gorm:"foreignKey:BillID" json:"bill,omitempty"`

	Status         string `gorm:"type:varchar(20);not null;default:'COMPLETED'" json:"status"`
	IdempotencyKey string `gorm:"type:varchar(64);uniqueIndex" json:"idempotency_key,omitempty"`
	Notes          string `gorm:"type:text" json:"notes"`

	IssuedByUserID uuid.UUID `gorm:"type:uuid;not null" json:"issued_by_user_id"`
	IssuedBy       User      `gorm:"foreignKey:IssuedByUserID" json:"issued_by,omitempty"`
	IssuedAt       time.Time `json:"issued_at"`

	Items []IPDMedicationIssueItem `gorm:"foreignKey:IssueID" json:"items,omitempty"`
}

func (IPDMedicationIssue) TableName() string {
	return "ipd_medication_issues"
}

// IPDMedicationIssueItem is one medicine line actually issued, priced at the
// selling rate captured at issue time.
type IPDMedicationIssueItem struct {
	BaseModel
	IssueID    uuid.UUID          `gorm:"type:uuid;not null;index" json:"issue_id"`
	Issue      IPDMedicationIssue `gorm:"foreignKey:IssueID" json:"issue,omitempty"`
	MedicineID uuid.UUID          `gorm:"type:uuid;not null;index" json:"medicine_id"`
	Medicine   Medicine           `gorm:"foreignKey:MedicineID" json:"medicine,omitempty"`

	Qty       float64 `gorm:"not null;default:0" json:"qty"`
	UnitPrice float64 `gorm:"type:decimal(10,4);not null;default:0" json:"unit_price"`
	TaxRate   float64 `gorm:"type:decimal(5,2);not null;default:0" json:"tax_rate"`
	Amount    float64 `gorm:"type:decimal(12,2);not null;default:0" json:"amount"`
	TaxAmount float64 `gorm:"type:decimal(12,2);not null;default:0" json:"tax_amount"`

	Allocations []IPDMedicationIssueBatchAllocation `gorm:"foreignKey:IssueItemID" json:"allocations,omitempty"`
}

func (IPDMedicationIssueItem) TableName() string {
	return "ipd_medication_issue_items"
}

// IPDMedicationIssueBatchAllocation records which batch (and how much) an
// issued line drew from, so batch stock is fully traceable and reversible.
type IPDMedicationIssueBatchAllocation struct {
	BaseModel
	IssueItemID uuid.UUID `gorm:"type:uuid;not null;index" json:"issue_item_id"`
	BatchID     uuid.UUID `gorm:"type:uuid;not null;index" json:"batch_id"`
	BatchNumber string    `gorm:"type:varchar(100)" json:"batch_number"`
	Qty         float64   `gorm:"not null;default:0" json:"qty"`
}

func (IPDMedicationIssueBatchAllocation) TableName() string {
	return "ipd_medication_issue_batch_allocations"
}

// IPDMedicationAdministration is one nurse-recorded outcome for a scheduled
// dose (GIVEN / MISSED / REFUSED / HELD). The unique index on
// (order, date, slot) prevents a dose being recorded twice.
type IPDMedicationAdministration struct {
	BaseModel
	OrderID     uuid.UUID          `gorm:"type:uuid;not null;uniqueIndex:idx_ipd_mar_order_slot,priority=1" json:"order_id"`
	Order       IPDMedicationOrder `gorm:"foreignKey:OrderID" json:"order,omitempty"`
	AdmissionID uuid.UUID          `gorm:"type:uuid;not null;index" json:"admission_id"`
	PatientID   uuid.UUID          `gorm:"type:uuid;not null;index" json:"patient_id"`

	ScheduledDate time.Time `gorm:"type:date;not null;uniqueIndex:idx_ipd_mar_order_slot,priority=2" json:"scheduled_date"`
	ScheduledSlot string    `gorm:"type:varchar(10);not null;uniqueIndex:idx_ipd_mar_order_slot,priority=3" json:"scheduled_slot"` // "08:00" or "PRN"

	Status           string     `gorm:"type:varchar(10);not null" json:"status"`
	AdministeredAt   *time.Time `json:"administered_at,omitempty"`
	AdministeredDose string     `gorm:"type:varchar(100)" json:"administered_dose"`
	// ConsumedQty is the quantity of medicine actually consumed by this
	// administration. Defaults to the order's DoseQuantity when not supplied.
	ConsumedQty    float64 `gorm:"not null;default:0" json:"consumed_qty"`
	Route          string  `gorm:"type:varchar(50)" json:"route"`
	Reason         string  `gorm:"type:text" json:"reason"`  // mandatory for MISSED/REFUSED/HELD
	Remarks        string  `gorm:"type:text" json:"remarks"` // optional extra notes
	NotifiedDoctor bool    `gorm:"not null;default:false" json:"notified_doctor"`

	NurseUserID uuid.UUID `gorm:"type:uuid;not null" json:"nurse_user_id"`
	Nurse       User      `gorm:"foreignKey:NurseUserID" json:"nurse,omitempty"`

	IdempotencyKey string `gorm:"type:varchar(64);uniqueIndex" json:"idempotency_key,omitempty"`
}

func (IPDMedicationAdministration) TableName() string {
	return "ipd_medication_administrations"
}

// IPDPrescriptionDocument is a handwritten prescription (or any clinical
// document) uploaded against an admission. Authorized staff may transcribe it
// into structured medication orders; a doctor must verify/sign off before the
// transcribed orders can be administered.
type IPDPrescriptionDocument struct {
	BaseModel
	PatientID   uuid.UUID `gorm:"type:uuid;not null;index" json:"patient_id"`
	AdmissionID uuid.UUID `gorm:"type:uuid;not null;index" json:"admission_id"`

	DocType  string `gorm:"type:varchar(60);not null;default:'HANDWRITTEN_PRESCRIPTION'" json:"doc_type"`
	Notes    string `gorm:"type:text" json:"notes"`
	FileName string `gorm:"type:varchar(255);not null" json:"file_name"`
	FilePath string `gorm:"type:varchar(500);not null" json:"file_path"`
	FileType string `gorm:"type:varchar(100)" json:"file_type"`
	FileSize int64  `gorm:"type:bigint" json:"file_size"`

	UploadedByUserID uuid.UUID `gorm:"type:uuid;not null" json:"uploaded_by_user_id"`
	UploadedBy       User      `gorm:"foreignKey:UploadedByUserID" json:"uploaded_by,omitempty"`

	TranscribedByUserID *uuid.UUID `gorm:"type:uuid" json:"transcribed_by_user_id,omitempty"`
	TranscribedBy       *User      `gorm:"foreignKey:TranscribedByUserID" json:"transcribed_by,omitempty"`
	TranscribedAt       *time.Time `json:"transcribed_at,omitempty"`
	TranscriptionNotes  string     `gorm:"type:text" json:"transcription_notes"`

	VerificationStatus    string     `gorm:"type:varchar(20);not null;default:'PENDING'" json:"verification_status"`
	VerifiedByUserID      *uuid.UUID `gorm:"type:uuid" json:"verified_by_user_id,omitempty"`
	VerifiedBy            *User      `gorm:"foreignKey:VerifiedByUserID" json:"verified_by,omitempty"`
	VerifiedAt            *time.Time `json:"verified_at,omitempty"`
	ClarificationRequired bool       `gorm:"not null;default:false" json:"clarification_required"`
	ClarificationNotes    string     `gorm:"type:text" json:"clarification_notes"`
}

func (IPDPrescriptionDocument) TableName() string {
	return "ipd_prescription_documents"
}

// IPDMedicationReturn records a returned medicine against an issue. Restock
// and billing adjustment happen only when the return is finalized, and the
// original issue is never deleted.
type IPDMedicationReturn struct {
	BaseModel
	ReturnNo string `gorm:"type:varchar(30);uniqueIndex;not null" json:"return_no"`

	IssueID     uuid.UUID          `gorm:"type:uuid;not null;index" json:"issue_id"`
	Issue       IPDMedicationIssue `gorm:"foreignKey:IssueID" json:"issue,omitempty"`
	IssueItemID uuid.UUID          `gorm:"type:uuid;not null;index" json:"issue_item_id"`
	MedicineID  uuid.UUID          `gorm:"type:uuid;not null;index" json:"medicine_id"`
	BatchID     *uuid.UUID         `gorm:"type:uuid;index" json:"batch_id,omitempty"`
	Qty         float64            `gorm:"not null;default:0" json:"qty"`
	Reason      string             `gorm:"type:text" json:"reason"`

	Restockable       bool    `gorm:"not null;default:false" json:"restockable"`
	RestockedQty      float64 `gorm:"not null;default:0" json:"restocked_qty"`
	NonRestockableQty float64 `gorm:"not null;default:0" json:"non_restockable_qty"`

	BillingAdjusted  bool       `gorm:"not null;default:false" json:"billing_adjusted"`
	AdjustedByUserID *uuid.UUID `gorm:"type:uuid" json:"adjusted_by_user_id,omitempty"`
	AdjustedBy       *User      `gorm:"foreignKey:AdjustedByUserID" json:"adjusted_by,omitempty"`
	AdjustedAt       *time.Time `json:"adjusted_at,omitempty"`

	CreatedByUserID uuid.UUID `gorm:"type:uuid;not null" json:"created_by_user_id"`
	CreatedBy       User      `gorm:"foreignKey:CreatedByUserID" json:"created_by,omitempty"`
}

func (IPDMedicationReturn) TableName() string {
	return "ipd_medication_returns"
}

// IPDMedicationIssueCounter tracks the last-issued IPD issue sequence per year
// so numbers look like IPH-2026-000001. A single row per year is locked and
// incremented inside the transaction that creates the issue.
type IPDMedicationIssueCounter struct {
	Year       int `gorm:"primaryKey"`
	LastNumber int `gorm:"not null;default:0"`
}

func (IPDMedicationIssueCounter) TableName() string {
	return "ipd_medication_issue_counters"
}

// IPDMedicationReturnCounter tracks the last-issued IPD return sequence per
// year so numbers look like IPR-2026-000001.
type IPDMedicationReturnCounter struct {
	Year       int `gorm:"primaryKey"`
	LastNumber int `gorm:"not null;default:0"`
}

func (IPDMedicationReturnCounter) TableName() string {
	return "ipd_medication_return_counters"
}
