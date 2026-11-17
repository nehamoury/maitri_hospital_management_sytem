package models

import (
	"time"

	"github.com/google/uuid"
)

// Prescription lifecycle.
//
//	PRESCRIBED ──verify──▶ VERIFIED ──dispense──▶ PARTIALLY_DISPENSED ──▶ DISPENSED
//	     │                    │                          │
//	     └────────────cancel──┴──────────────────────────┴──▶ CANCELLED
//
// A prescription must be VERIFIED before the pharmacy may issue medicines.
// DISPENSED prescriptions cannot be cancelled (the patient already received the
// full course); partially dispensed ones can be cancelled without touching the
// stock, batches or pharmacy bill of what was already issued.
const (
	PrescriptionPrescribed         = "PRESCRIBED"
	PrescriptionVerified           = "VERIFIED"
	PrescriptionPartiallyDispensed = "PARTIALLY_DISPENSED"
	PrescriptionDispensed          = "DISPENSED"
	PrescriptionCancelled          = "CANCELLED"
)

// PrescriptionStatuses lists every valid status for validation/UI loops.
func PrescriptionStatuses() []string {
	return []string{
		PrescriptionPrescribed,
		PrescriptionVerified,
		PrescriptionPartiallyDispensed,
		PrescriptionDispensed,
		PrescriptionCancelled,
	}
}

// IsValidPrescriptionStatus reports whether s is a known status value.
func IsValidPrescriptionStatus(s string) bool {
	switch s {
	case PrescriptionPrescribed, PrescriptionVerified,
		PrescriptionPartiallyDispensed, PrescriptionDispensed, PrescriptionCancelled:
		return true
	}
	return false
}

// CanTransitionPrescription is the single source of truth for the status
// machine. Any status change that is not listed here is rejected by the
// repository, regardless of which endpoint triggered it.
func CanTransitionPrescription(from, to string) bool {
	switch to {
	case PrescriptionVerified:
		return from == PrescriptionPrescribed
	case PrescriptionCancelled:
		return from == PrescriptionPrescribed ||
			from == PrescriptionVerified ||
			from == PrescriptionPartiallyDispensed
	case PrescriptionPartiallyDispensed, PrescriptionDispensed:
		// Managed exclusively by the dispensing workflow (which also deducts
		// stock). A direct HTTP status change must never reach these states.
		return from == PrescriptionVerified || from == PrescriptionPartiallyDispensed
	}
	return false
}

// PrescriptionIsDispensable reports whether the pharmacy may issue medicines
// against this prescription right now.
func PrescriptionIsDispensable(status string) bool {
	return status == PrescriptionVerified || status == PrescriptionPartiallyDispensed
}

// Prescription is a doctor's order of medicines during a consultation.
type Prescription struct {
	BaseModel
	EncounterID uuid.UUID          `gorm:"type:uuid;not null;index" json:"encounter_id"`
	Encounter   Encounter          `gorm:"foreignKey:EncounterID" json:"encounter,omitempty"`
	DoctorID    uuid.UUID          `gorm:"type:uuid;not null" json:"doctor_id"`
	Doctor      Doctor             `gorm:"foreignKey:DoctorID" json:"doctor,omitempty"`
	Status      string             `gorm:"type:varchar(20);not null;default:'PRESCRIBED'" json:"status"`
	Notes       string             `gorm:"type:text" json:"notes"`
	Items       []PrescriptionItem `gorm:"foreignKey:PrescriptionID" json:"items,omitempty"`

	// Verification is recorded when the pharmacy confirms the prescription is
	// clinically valid and can be dispensed.
	VerifiedAt       *time.Time `json:"verified_at,omitempty"`
	VerifiedByUserID *uuid.UUID `gorm:"type:uuid;index" json:"verified_by_user_id,omitempty"`
	VerifiedBy       *User      `gorm:"foreignKey:VerifiedByUserID" json:"verified_by,omitempty"`

	// Cancellation freezes the prescription; already dispensed lines, their
	// stock movements and pharmacy bill are intentionally left untouched.
	CancelledAt        *time.Time `json:"cancelled_at,omitempty"`
	CancelledByUserID  *uuid.UUID `gorm:"type:uuid;index" json:"cancelled_by_user_id,omitempty"`
	CancelledBy        *User      `gorm:"foreignKey:CancelledByUserID" json:"cancelled_by,omitempty"`
	CancellationReason string     `gorm:"type:text;default:''" json:"cancellation_reason"`

	// StatusHistory is the immutable transition trail (preloaded on detail).
	StatusHistory []PrescriptionStatusHistory `gorm:"foreignKey:PrescriptionID" json:"status_history,omitempty"`
}

func (Prescription) TableName() string {
	return "prescriptions"
}

// PrescriptionItem is a single medicine line in a prescription.
type PrescriptionItem struct {
	BaseModel
	PrescriptionID uuid.UUID    `gorm:"type:uuid;not null;index" json:"prescription_id"`
	Prescription   Prescription `gorm:"foreignKey:PrescriptionID" json:"prescription,omitempty"`

	Medicine     string `gorm:"type:varchar(200);not null" json:"medicine"`
	Formulation  string `gorm:"type:varchar(100)" json:"formulation"` // e.g. Vati, Churna, Kwath, Taila
	Dose         string `gorm:"type:varchar(100)" json:"dose"`
	Frequency    string `gorm:"type:varchar(100)" json:"frequency"`
	Duration     string `gorm:"type:varchar(100)" json:"duration"`
	Quantity     int    `gorm:"default:0" json:"quantity"`
	Anupana      string `gorm:"type:varchar(100)" json:"anupana"`
	Route        string `gorm:"type:varchar(50)" json:"route"`
	Instructions string `gorm:"type:text" json:"instructions"`

	DispensedQty int `gorm:"default:0" json:"dispensed_qty"`
}

func (PrescriptionItem) TableName() string {
	return "prescription_items"
}

// PrescriptionStatusHistory is one immutable audit row per status transition.
// It records who changed the status, when, from/to which status and why, so a
// prescription's lifecycle is fully reconstructable without relying on the
// generic audit log.
type PrescriptionStatusHistory struct {
	BaseModel
	PrescriptionID uuid.UUID `gorm:"type:uuid;not null;index:idx_rx_status_history_prescription" json:"prescription_id"`

	FromStatus string `gorm:"type:varchar(20);not null" json:"from_status"`
	ToStatus   string `gorm:"type:varchar(20);not null" json:"to_status"`
	Reason     string `gorm:"type:text" json:"reason"`

	ChangedByUserID uuid.UUID `gorm:"type:uuid;not null;index" json:"changed_by_user_id"`
	ChangedBy       User      `gorm:"foreignKey:ChangedByUserID" json:"changed_by,omitempty"`
}

func (PrescriptionStatusHistory) TableName() string {
	return "prescription_status_history"
}
