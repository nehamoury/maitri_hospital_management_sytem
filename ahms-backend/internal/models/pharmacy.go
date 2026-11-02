package models

import (
	"time"

	"github.com/google/uuid"
)

// Inventory transaction types. Every physical stock movement is recorded as
// one of these so the balance can be reconstructed from the ledger.
const (
	InventoryPurchase   = "PURCHASE"
	InventoryDispense   = "DISPENSE"
	InventoryReturn     = "RETURN"
	InventoryAdjustment = "ADJUSTMENT"
	InventoryWriteOff   = "WRITE_OFF"
	InventoryPurchaseRet = "PURCHASE_RETURN"
)

// Batch eligibility statuses. Only ACTIVE batches count as dispensable stock.
const (
	BatchActive   = "ACTIVE"
	BatchBlocked  = "BLOCKED"
	BatchRecalled = "RECALLED"
	BatchDisposed = "DISPOSED"
)

// Medicine is an item in the pharmacy medicine master. Batch quantities and
// expiry now live on MedicineBatch; StockQty here is a cached total of the
// eligible (non-expired, ACTIVE) batch base units, kept in step with the
// ledger inside the same DB transaction.
type Medicine struct {
	BaseModel
	Name        string `gorm:"type:varchar(200);uniqueIndex;not null" json:"name"`
	GenericName string `gorm:"type:varchar(200)" json:"generic_name"`
	BrandName   string `gorm:"type:varchar(200)" json:"brand_name"`
	Category    string `gorm:"type:varchar(100)" json:"category"`
	Manufacturer string `gorm:"type:varchar(200)" json:"manufacturer"`

	MedicineType string `gorm:"type:varchar(50)" json:"medicine_type"` // tablet, capsule, syrup, injection, ointment...
	Strength     string `gorm:"type:varchar(50)"  json:"strength"`      // e.g. 500 mg
	DosageForm   string `gorm:"type:varchar(50)"  json:"dosage_form"`   // e.g. tablet, oral liquid
	Formulation  string `gorm:"type:varchar(100)" json:"formulation"`   // e.g. Vati, Churna, Kwath, Taila

	// Units and packaging. Unit/StockUnit are the base dispensing unit (tablet, ml);
	// PurchaseUnit is how it is bought (strip, bottle); PackSize converts one
	// purchase unit into that many base units.
	Unit           string `gorm:"type:varchar(20)" json:"unit"`
	StockUnit      string `gorm:"type:varchar(20)" json:"stock_unit"`
	DispensingUnit string `gorm:"type:varchar(20)" json:"dispensing_unit"`
	PurchaseUnit   string `gorm:"type:varchar(20)" json:"purchase_unit"`
	PackSize       int    `gorm:"not null;default:1" json:"pack_size"`

	// Pricing per base unit. TaxRate is a percentage applied at billing.
	PurchasePrice float64 `gorm:"type:decimal(10,4);not null;default:0" json:"purchase_price"`
	SellingPrice  float64 `gorm:"type:decimal(10,4);not null;default:0" json:"selling_price"`
	TaxRate       float64 `gorm:"type:decimal(5,2);not null;default:0" json:"tax_rate"`

	// Stock thresholds and cached balance.
	StockQty          float64 `gorm:"not null;default:0" json:"stock_qty"`
	LowStockThreshold float64 `gorm:"not null;default:10" json:"low_stock_threshold"`
	ReorderLevel      float64 `gorm:"not null;default:0" json:"reorder_level"`

	IsActive bool `gorm:"default:true" json:"is_active"`

	// Deprecated: legacy single-batch columns kept only so existing rows and the
	// pre-batch UI keep working during migration. New code must read batch data
	// from MedicineBatch instead.
	BatchNumber string     `gorm:"type:varchar(100)" json:"batch_number"`
	ExpiryDate  *time.Time `json:"expiry_date"`
}

func (Medicine) TableName() string {
	return "medicines"
}

// MedicineBatch is a batch-level stock record. The same medicine can have many
// batches with different expiry dates and purchase costs. RemainingQty is the
// batch balance in base units and is the source of truth for dispensable stock.
type MedicineBatch struct {
	BaseModel
	MedicineID  uuid.UUID `gorm:"type:uuid;not null;index;uniqueIndex:idx_batch_per_medicine" json:"medicine_id"`
	Medicine    Medicine  `gorm:"foreignKey:MedicineID" json:"medicine,omitempty"`
	BatchNumber string    `gorm:"type:varchar(100);not null;uniqueIndex:idx_batch_per_medicine" json:"batch_number"`

	ExpiryDate *time.Time `json:"expiry_date"`

	PurchasePrice float64  `gorm:"type:decimal(10,4);not null;default:0" json:"purchase_price"` // cost per base unit
	SellingPrice  *float64 `gorm:"type:decimal(10,4)" json:"selling_price,omitempty"`           // optional per-base-unit override

	ReceivedQty  float64 `gorm:"not null;default:0" json:"received_qty"`
	RemainingQty float64 `gorm:"not null;default:0" json:"remaining_qty"`

	SupplierID            *uuid.UUID `gorm:"type:uuid;index" json:"supplier_id,omitempty"`
	PurchaseInvoiceID     *uuid.UUID `gorm:"type:uuid;index" json:"purchase_invoice_id,omitempty"`
	PurchaseInvoiceItemID *uuid.UUID `gorm:"type:uuid" json:"purchase_invoice_item_id,omitempty"`

	Status string `gorm:"type:varchar(20);not null;default:'ACTIVE'" json:"status"`
	Notes  string `gorm:"type:text" json:"notes"`
}

func (MedicineBatch) TableName() string {
	return "medicine_batches"
}

// IsDispensable reports whether this batch can contribute to available stock
// right now: it must be ACTIVE and not expired.
func (b *MedicineBatch) IsDispensable(now time.Time) bool {
	if b.Status != BatchActive {
		return false
	}
	if b.ExpiryDate != nil && !b.ExpiryDate.After(now) {
		return false
	}
	return b.RemainingQty > 0.0000001
}

// InventoryTransaction records every stock movement. Every movement has a
// type and a balance-after so the full history is reconstructable.
type InventoryTransaction struct {
	BaseModel
	MedicineID   uuid.UUID `gorm:"type:uuid;not null;index" json:"medicine_id"`
	Medicine     Medicine  `gorm:"foreignKey:MedicineID" json:"medicine,omitempty"`
	BatchID      *uuid.UUID `gorm:"type:uuid;index" json:"batch_id,omitempty"`
	Type         string    `gorm:"type:varchar(20);not null" json:"type"`
	Quantity     float64   `gorm:"not null" json:"quantity"`
	BalanceAfter float64   `gorm:"not null" json:"balance_after"`
	BatchNumber  string    `gorm:"type:varchar(100)" json:"batch_number"`
	ReferenceID  string    `gorm:"type:varchar(64);index" json:"reference_id,omitempty"`
	Notes        string    `gorm:"type:text" json:"notes"`

	CreatedByUserID uuid.UUID `gorm:"type:uuid;not null" json:"created_by_user_id"`
	CreatedBy       User      `gorm:"foreignKey:CreatedByUserID" json:"created_by,omitempty"`
}

func (InventoryTransaction) TableName() string {
	return "inventory_transactions"
}
