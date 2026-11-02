package models

import (
	"time"

	"github.com/google/uuid"
)

// Dispensing statuses.
const (
	DispensingCompleted = "COMPLETED"
	DispensingReversed  = "REVERSED"
)

// Dispensing is one confirmed dispensing event against a prescription. It
// captures the actual quantities handed out, links to the generated pharmacy
// bill, and carries an idempotency key so a retried submit never double-deducts.
type Dispensing struct {
	BaseModel
	PrescriptionID uuid.UUID    `gorm:"type:uuid;not null;index" json:"prescription_id"`
	Prescription   Prescription `gorm:"foreignKey:PrescriptionID" json:"prescription,omitempty"`
	EncounterID    uuid.UUID    `gorm:"type:uuid;not null;index" json:"encounter_id"`
	PatientID      uuid.UUID    `gorm:"type:uuid;not null;index" json:"patient_id"`
	BillID         *uuid.UUID   `gorm:"type:uuid;index" json:"bill_id,omitempty"`
	Bill           Bill         `gorm:"foreignKey:BillID" json:"bill,omitempty"`

	Status           string `gorm:"type:varchar(20);not null;default:'COMPLETED'" json:"status"`
	IdempotencyKey   string `gorm:"type:varchar(64);uniqueIndex" json:"idempotency_key,omitempty"`
	DispensedAt      time.Time `json:"dispensed_at"`
	Notes            string `gorm:"type:text" json:"notes"`

	CreatedByUserID uuid.UUID `gorm:"type:uuid;not null" json:"created_by_user_id"`
	CreatedBy       User      `gorm:"foreignKey:CreatedByUserID" json:"created_by,omitempty"`

	Items []DispensingItem `gorm:"foreignKey:DispensingID" json:"items,omitempty"`
}

func (Dispensing) TableName() string {
	return "dispensings"
}

// DispensingItem is a medicine line actually dispensed, priced at the selling
// rate captured at dispense time (historical prices never drift with the master).
type DispensingItem struct {
	BaseModel
	DispensingID       uuid.UUID `gorm:"type:uuid;not null;index" json:"dispensing_id"`
	PrescriptionItemID uuid.UUID `gorm:"type:uuid;not null;index" json:"prescription_item_id"`
	MedicineID         uuid.UUID `gorm:"type:uuid;not null;index" json:"medicine_id"`
	Medicine           Medicine  `gorm:"foreignKey:MedicineID" json:"medicine,omitempty"`

	DispensedQty float64 `gorm:"not null;default:0" json:"dispensed_qty"` // base units
	UnitPrice    float64 `gorm:"type:decimal(10,4);not null;default:0" json:"unit_price"`
	TaxRate      float64 `gorm:"type:decimal(5,2);not null;default:0" json:"tax_rate"`
	Amount       float64 `gorm:"type:decimal(12,2);not null;default:0" json:"amount"` // qty * unit price (pre-tax)
	TaxAmount    float64 `gorm:"type:decimal(12,2);not null;default:0" json:"tax_amount"`

	Allocations []DispensingBatchAllocation `gorm:"foreignKey:DispensingItemID" json:"allocations,omitempty"`
}

func (DispensingItem) TableName() string {
	return "dispensing_items"
}

// DispensingBatchAllocation records which batch (and how much) was actually
// taken from, so batch stock is fully traceable and reversible.
type DispensingBatchAllocation struct {
	BaseModel
	DispensingItemID uuid.UUID `gorm:"type:uuid;not null;index" json:"dispensing_item_id"`
	BatchID          uuid.UUID `gorm:"type:uuid;not null;index" json:"batch_id"`
	BatchNumber      string    `gorm:"type:varchar(100)" json:"batch_number"`
	Qty              float64   `gorm:"not null;default:0" json:"qty"`
}

func (DispensingBatchAllocation) TableName() string {
	return "dispensing_batch_allocations"
}
