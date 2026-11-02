package models

import (
	"time"

	"github.com/google/uuid"
)

// Purchase invoice lifecycle. Stock is only added on FINALIZE; DRAFT rows never
// touch inventory, and re-finalizing an already-finalized invoice is a no-op.
const (
	PurchaseDraft     = "DRAFT"
	PurchaseFinalized = "FINALIZED"
	PurchaseCancelled = "CANCELLED"
)

// Supplier is a medicine vendor.
type Supplier struct {
	BaseModel
	Name             string `gorm:"type:varchar(200);uniqueIndex;not null" json:"name"`
	ContactPerson    string `gorm:"type:varchar(150)" json:"contact_person"`
	Phone            string `gorm:"type:varchar(30)"  json:"phone"`
	Email            string `gorm:"type:varchar(150)" json:"email"`
	Address          string `gorm:"type:text" json:"address"`
	GSTIN            string `gorm:"type:varchar(20)"  json:"gstin"`
	PaymentTermsDays int    `gorm:"not null;default:0" json:"payment_terms_days"`
	IsActive         bool   `gorm:"default:true" json:"is_active"`
	Notes            string `gorm:"type:text" json:"notes"`
}

func (Supplier) TableName() string {
	return "suppliers"
}

// PurchaseInvoice is a supplier invoice header with financial totals and
// payment tracking. Outstanding = TotalAmount - AmountPaid.
type PurchaseInvoice struct {
	BaseModel
	SupplierID    uuid.UUID `gorm:"type:uuid;not null;index;uniqueIndex:idx_supplier_invoice" json:"supplier_id"`
	Supplier      Supplier  `gorm:"foreignKey:SupplierID" json:"supplier,omitempty"`
	InvoiceNumber string    `gorm:"type:varchar(60);not null;uniqueIndex:idx_supplier_invoice" json:"invoice_number"`

	InvoiceDate  time.Time  `json:"invoice_date"`
	PurchaseDate *time.Time `json:"purchase_date,omitempty"`

	Subtotal     float64 `gorm:"type:decimal(12,2);not null;default:0" json:"subtotal"`
	Discount     float64 `gorm:"type:decimal(12,2);not null;default:0" json:"discount"`
	TaxAmount    float64 `gorm:"type:decimal(12,2);not null;default:0" json:"tax_amount"`
	OtherCharges float64 `gorm:"type:decimal(12,2);not null;default:0" json:"other_charges"`
	TotalAmount  float64 `gorm:"type:decimal(12,2);not null;default:0" json:"total_amount"`

	AmountPaid    float64 `gorm:"type:decimal(12,2);not null;default:0" json:"amount_paid"`
	Outstanding   float64 `gorm:"type:decimal(12,2);not null;default:0" json:"outstanding"`
	ReturnAmount  float64 `gorm:"type:decimal(12,2);not null;default:0" json:"return_amount"`
	PaymentMethod string  `gorm:"type:varchar(20);not null;default:'CASH'" json:"payment_method"`
	PaymentStatus string  `gorm:"type:varchar(20);not null;default:'UNPAID'" json:"payment_status"`

	Status      string     `gorm:"type:varchar(20);not null;default:'DRAFT'" json:"status"`
	FinalizedAt *time.Time `json:"finalized_at,omitempty"`
	Notes       string     `gorm:"type:text" json:"notes"`

	CreatedByUserID uuid.UUID `gorm:"type:uuid;not null" json:"created_by_user_id"`

	Items []PurchaseInvoiceItem `gorm:"foreignKey:PurchaseInvoiceID" json:"items,omitempty"`
}

func (PurchaseInvoice) TableName() string {
	return "purchase_invoices"
}

// PurchaseInvoiceItem is one medicine line on a purchase invoice. Quantities
// are captured in the purchase unit (e.g. strips) and converted into base
// units (e.g. tablets) via PackSize. ReceivedBaseUnits is the actual quantity
// added to stock on finalize and may differ from BaseUnits when fewer/more
// units physically arrived.
type PurchaseInvoiceItem struct {
	BaseModel
	PurchaseInvoiceID uuid.UUID `gorm:"type:uuid;not null;index;uniqueIndex:idx_purchase_line" json:"purchase_invoice_id"`
	MedicineID        uuid.UUID `gorm:"type:uuid;not null;index" json:"medicine_id"`
	Medicine          Medicine  `gorm:"foreignKey:MedicineID" json:"medicine,omitempty"`

	BatchNumber string     `gorm:"type:varchar(100);not null;uniqueIndex:idx_purchase_line" json:"batch_number"`
	ExpiryDate  *time.Time `json:"expiry_date,omitempty"`

	PurchaseUnit      string  `gorm:"type:varchar(20)" json:"purchase_unit"`
	PurchaseQty       float64 `gorm:"not null;default:0" json:"purchase_qty"` // in purchase units (strips)
	PackSize          int     `gorm:"not null;default:1" json:"pack_size"`    // base units per purchase unit
	BaseUnits         float64 `gorm:"not null;default:0" json:"base_units"`   // PurchaseQty * PackSize
	ReceivedBaseUnits float64 `gorm:"not null;default:0" json:"received_base_units"`

	UnitCost            float64 `gorm:"type:decimal(10,4);not null;default:0" json:"unit_cost"`              // per base unit
	PurchaseRatePerUnit float64 `gorm:"type:decimal(10,4);not null;default:0" json:"purchase_rate_per_unit"` // per purchase unit
	Discount            float64 `gorm:"type:decimal(12,2);not null;default:0" json:"discount"`
	Tax                 float64 `gorm:"type:decimal(12,2);not null;default:0" json:"tax"`
	LineTotal           float64 `gorm:"type:decimal(12,2);not null;default:0" json:"line_total"`
}

func (PurchaseInvoiceItem) TableName() string {
	return "purchase_invoice_items"
}
