// Package pharmacy implements the medicine master, inventory stock and
// prescription dispensing workflow.
package pharmacy

import (
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/prescriptions"
	"github.com/google/uuid"
)

// PrescriptionResponse aliases the prescriptions package shape so Swagger
// can render the dispense response.
type PrescriptionResponse = prescriptions.PrescriptionResponse

// CreateMedicineRequest is the payload for POST /medicines.
type CreateMedicineRequest struct {
	Name              string  `json:"name" binding:"required,min=2,max=200"`
	GenericName       string  `json:"generic_name" binding:"max=200"`
	BrandName         string  `json:"brand_name" binding:"max=200"`
	Category          string  `json:"category" binding:"max=100"`
	Manufacturer      string  `json:"manufacturer" binding:"max=200"`
	MedicineType      string  `json:"medicine_type" binding:"max=50"`
	Strength          string  `json:"strength" binding:"max=50"`
	DosageForm        string  `json:"dosage_form" binding:"max=50"`
	Formulation       string  `json:"formulation" binding:"max=100"`
	Unit              string  `json:"unit" binding:"max=20"`
	StockUnit         string  `json:"stock_unit" binding:"max=20"`
	DispensingUnit    string  `json:"dispensing_unit" binding:"max=20"`
	PurchaseUnit      string  `json:"purchase_unit" binding:"max=20"`
	PackSize          int     `json:"pack_size" binding:"gte=0"`
	SellingPrice      float64 `json:"selling_price" binding:"gte=0"`
	TaxRate           float64 `json:"tax_rate" binding:"gte=0"`
	LowStockThreshold float64 `json:"low_stock_threshold" binding:"gte=0"`
	ReorderLevel      float64 `json:"reorder_level" binding:"gte=0"`

	// Optional opening stock; received as a batch so the ledger stays the source of truth.
	StockQty    float64 `json:"stock_qty" binding:"gte=0"`
	BatchNumber string  `json:"batch_number" binding:"max=100"`
	ExpiryDate  string  `json:"expiry_date"` // YYYY-MM-DD
}

// UpdateMedicineRequest is the payload for PUT /medicines/{id}.
type UpdateMedicineRequest struct {
	Name              string  `json:"name" binding:"required,min=2,max=200"`
	GenericName       string  `json:"generic_name" binding:"max=200"`
	BrandName         string  `json:"brand_name" binding:"max=200"`
	Category          string  `json:"category" binding:"max=100"`
	Manufacturer      string  `json:"manufacturer" binding:"max=200"`
	MedicineType      string  `json:"medicine_type" binding:"max=50"`
	Strength          string  `json:"strength" binding:"max=50"`
	DosageForm        string  `json:"dosage_form" binding:"max=50"`
	Formulation       string  `json:"formulation" binding:"max=100"`
	Unit              string  `json:"unit" binding:"max=20"`
	StockUnit         string  `json:"stock_unit" binding:"max=20"`
	DispensingUnit    string  `json:"dispensing_unit" binding:"max=20"`
	PurchaseUnit      string  `json:"purchase_unit" binding:"max=20"`
	PackSize          int     `json:"pack_size" binding:"gte=0"`
	SellingPrice      float64 `json:"selling_price" binding:"gte=0"`
	TaxRate           float64 `json:"tax_rate" binding:"gte=0"`
	LowStockThreshold float64 `json:"low_stock_threshold" binding:"gte=0"`
	ReorderLevel      float64 `json:"reorder_level" binding:"gte=0"`
	ExpiryDate        string  `json:"expiry_date"` // YYYY-MM-DD
	IsActive          *bool   `json:"is_active"`
}

// StockAdjustRequest is the payload for POST /medicines/{id}/stock.
// Positive quantity adds stock (purchase), negative removes it (adjustment).
// Deprecated: stock receipts must go through POST /medicines/{id}/receive so a
// batch row is always created; corrections use POST /batches/{id}/adjust.
type StockAdjustRequest struct {
	Quantity    float64 `json:"quantity" binding:"required"`
	BatchNumber string  `json:"batch_number"`
	Notes       string  `json:"notes"`
}

// ReceiveStockRequest is the payload for POST /medicines/{id}/receive. It books
// a physical stock receipt into a batch (created when the batch number is new),
// so medicine_batches stays the single source of truth for dispensable stock.
type ReceiveStockRequest struct {
	Quantity      float64  `json:"quantity" binding:"required,gt=0"`
	BatchNumber   string   `json:"batch_number" binding:"required,min=1,max=100"`
	ExpiryDate    string   `json:"expiry_date"` // YYYY-MM-DD
	PurchasePrice float64  `json:"purchase_price" binding:"gte=0"`
	SellingPrice  *float64 `json:"selling_price" binding:"omitempty,gte=0"`
	SupplierID    string   `json:"supplier_id" binding:"omitempty,uuid"`
	Reference     string   `json:"reference" binding:"max=200"`
	Notes         string   `json:"notes" binding:"max=500"`
}

// DispenseItem is one prescription line to dispense. medicine_id is required
// because prescription lines only store a free-text medicine name; the batch
// allocation (FEFO or an explicit batch) resolves against the medicine master.
type DispenseItem struct {
	PrescriptionItemID string `json:"prescription_item_id" binding:"required,uuid"`
	Quantity           int    `json:"quantity" binding:"required,gt=0"`
	MedicineID         string `json:"medicine_id" binding:"required,uuid"`
	BatchID            string `json:"batch_id" binding:"omitempty,uuid"`
}

// DispenseRequest is the payload for POST /prescriptions/{id}/dispense.
// idempotency_key makes a retried submit safe: replaying the same key returns
// the original dispensing without deducting stock twice.
type DispenseRequest struct {
	Items          []DispenseItem `json:"items" binding:"required,min=1,dive"`
	IdempotencyKey string         `json:"idempotency_key" binding:"max=64"`
	PaymentMethod  string         `json:"payment_method" binding:"max=20"`
	AmountPaid     *float64       `json:"amount_paid" binding:"omitempty,gte=0"`
	Discount       float64        `json:"discount" binding:"gte=0"`
	Notes          string         `json:"notes"`
}

// DispenseBillResponse is the pharmacy bill generated by a dispensing.
type DispenseBillResponse struct {
	ID            string  `json:"id"`
	BillNo        string  `json:"bill_no"`
	TotalAmount   float64 `json:"total_amount"`
	TaxAmount     float64 `json:"tax_amount"`
	Discount      float64 `json:"discount"`
	NetAmount     float64 `json:"net_amount"`
	PaidAmount    float64 `json:"paid_amount"`
	DueAmount     float64 `json:"due_amount"`
	PaymentStatus string  `json:"payment_status"`
}

// DispenseAllocationResponse shows which batch a dispensed quantity came from.
type DispenseAllocationResponse struct {
	BatchNumber string  `json:"batch_number"`
	Qty         float64 `json:"qty"`
}

// DispenseItemResponse is one dispensed medicine line with its batches.
type DispenseItemResponse struct {
	MedicineName string                       `json:"medicine_name"`
	DispensedQty float64                      `json:"dispensed_qty"`
	UnitPrice    float64                      `json:"unit_price"`
	Amount       float64                      `json:"amount"`
	TaxAmount    float64                      `json:"tax_amount"`
	Allocations  []DispenseAllocationResponse `json:"allocations"`
}

// DispenseResponse is the public result of a successful dispensing.
type DispenseResponse struct {
	DispensingID       string                 `json:"dispensing_id"`
	PrescriptionID     string                 `json:"prescription_id"`
	Status             string                 `json:"status"`
	Duplicate          bool                   `json:"duplicate"`
	Bill               *DispenseBillResponse  `json:"bill,omitempty"`
	Items              []DispenseItemResponse `json:"items"`
	PrescriptionStatus string                 `json:"prescription_status"`
}

func toDispenseResponse(d *models.Dispensing, duplicate bool) DispenseResponse {
	resp := DispenseResponse{
		DispensingID:       d.ID.String(),
		PrescriptionID:     d.PrescriptionID.String(),
		Status:             d.Status,
		Duplicate:          duplicate,
		PrescriptionStatus: d.Prescription.Status,
	}
	if d.Bill.ID != uuid.Nil {
		resp.Bill = &DispenseBillResponse{
			ID:            d.Bill.ID.String(),
			BillNo:        d.Bill.BillNo,
			TotalAmount:   d.Bill.TotalAmount,
			TaxAmount:     d.Bill.TaxAmount,
			Discount:      d.Bill.Discount,
			NetAmount:     d.Bill.NetAmount,
			PaidAmount:    d.Bill.PaidAmount,
			DueAmount:     d.Bill.DueAmount,
			PaymentStatus: d.Bill.PaymentStatus,
		}
	}
	for i := range d.Items {
		it := &d.Items[i]
		item := DispenseItemResponse{
			MedicineName: it.Medicine.Name,
			DispensedQty: it.DispensedQty,
			UnitPrice:    it.UnitPrice,
			Amount:       it.Amount,
			TaxAmount:    it.TaxAmount,
		}
		for j := range it.Allocations {
			al := &it.Allocations[j]
			item.Allocations = append(item.Allocations, DispenseAllocationResponse{BatchNumber: al.BatchNumber, Qty: al.Qty})
		}
		resp.Items = append(resp.Items, item)
	}
	return resp
}

// MedicineResponse is the public shape of a medicine with stock.
type MedicineResponse struct {
	ID                string  `json:"id"`
	Name              string  `json:"name"`
	GenericName       string  `json:"generic_name"`
	BrandName         string  `json:"brand_name"`
	Category          string  `json:"category"`
	Manufacturer      string  `json:"manufacturer"`
	MedicineType      string  `json:"medicine_type"`
	Strength          string  `json:"strength"`
	DosageForm        string  `json:"dosage_form"`
	Formulation       string  `json:"formulation"`
	Unit              string  `json:"unit"`
	StockUnit         string  `json:"stock_unit"`
	DispensingUnit    string  `json:"dispensing_unit"`
	PurchaseUnit      string  `json:"purchase_unit"`
	PackSize          int     `json:"pack_size"`
	SellingPrice      float64 `json:"selling_price"`
	PurchasePrice     float64 `json:"purchase_price"`
	TaxRate           float64 `json:"tax_rate"`
	StockQty          float64 `json:"stock_qty"`
	LowStockThreshold float64 `json:"low_stock_threshold"`
	ReorderLevel      float64 `json:"reorder_level"`
	IsActive          bool    `json:"is_active"`
	LowStock          bool    `json:"low_stock"`
	OutOfStock        bool    `json:"out_of_stock"`
	IsExpired         bool    `json:"is_expired"`
	NearExpiry        bool    `json:"near_expiry"`
	CreatedAt         string  `json:"created_at"`
}

// ReturnStockRequest is the payload for POST /medicines/{id}/return.
type ReturnStockRequest struct {
	Quantity    float64 `json:"quantity" binding:"required,gt=0"`
	BatchNumber string  `json:"batch_number"`
	Notes       string  `json:"notes"`
}

// BatchAdjustRequest is the payload for POST /batches/{id}/adjust. Quantity is
// signed (negative for write-off/damage/expiry, positive for an approved
// recount) and reason is mandatory so the ledger stays auditable.
type BatchAdjustRequest struct {
	Quantity float64 `json:"quantity" binding:"required"`
	Reason   string  `json:"reason" binding:"required,min=2,max=500"`
	Kind     string  `json:"kind" binding:"omitempty,oneof=ADJUSTMENT WRITE_OFF EXPIRED"`
}

// ReturnDispensingRequest is the payload for POST /dispensings/{id}/return.
// A reason is mandatory so the restock and refund stay auditable.
type ReturnDispensingRequest struct {
	Reason string `json:"reason" binding:"required,min=2,max=500"`
}

// PurchaseReturnRequest is the payload for POST /purchases/{id}/returns. It
// returns a base-unit quantity of one finalized purchase line to the supplier.
type PurchaseReturnRequest struct {
	ItemID   uuid.UUID `json:"item_id" binding:"required,uuid"`
	Quantity float64   `json:"quantity" binding:"required,gt=0"`
	Reason   string    `json:"reason" binding:"required,min=2,max=500"`
}

func toMedicineResponse(m *models.Medicine) MedicineResponse {
	expiryStr := ""
	isExpired := false
	nearExpiry := false
	if m.ExpiryDate != nil {
		expiryStr = m.ExpiryDate.Format("2006-01-02")
		isExpired = m.ExpiryDate.Before(time.Now())
		nearExpiry = !isExpired && m.ExpiryDate.Before(time.Now().AddDate(0, 3, 0))
	}
	_ = expiryStr
	return MedicineResponse{
		ID:                m.ID.String(),
		Name:              m.Name,
		GenericName:       m.GenericName,
		BrandName:         m.BrandName,
		Category:          m.Category,
		Manufacturer:      m.Manufacturer,
		MedicineType:      m.MedicineType,
		Strength:          m.Strength,
		DosageForm:        m.DosageForm,
		Formulation:       m.Formulation,
		Unit:              m.Unit,
		StockUnit:         m.StockUnit,
		DispensingUnit:    m.DispensingUnit,
		PurchaseUnit:      m.PurchaseUnit,
		PackSize:          m.PackSize,
		SellingPrice:      m.SellingPrice,
		PurchasePrice:     m.PurchasePrice,
		TaxRate:           m.TaxRate,
		StockQty:          m.StockQty,
		LowStockThreshold: m.LowStockThreshold,
		ReorderLevel:      m.ReorderLevel,
		IsActive:          m.IsActive,
		LowStock:          m.StockQty <= m.LowStockThreshold,
		OutOfStock:        m.StockQty <= 0.001,
		IsExpired:         isExpired,
		NearExpiry:        nearExpiry,
		CreatedAt:         m.CreatedAt.Format(time.RFC3339),
	}
}

// InventoryTransactionResponse is a stock movement record.
type InventoryTransactionResponse struct {
	ID           string  `json:"id"`
	MedicineName string  `json:"medicine_name"`
	Type         string  `json:"type"`
	Quantity     float64 `json:"quantity"`
	BalanceAfter float64 `json:"balance_after"`
	BatchNumber  string  `json:"batch_number"`
	ReferenceID  string  `json:"reference_id,omitempty"`
	Notes        string  `json:"notes"`
	CreatedAt    string  `json:"created_at"`
}

func toTxResponse(t *models.InventoryTransaction) InventoryTransactionResponse {
	return InventoryTransactionResponse{
		ID:           t.ID.String(),
		MedicineName: t.Medicine.Name,
		Type:         t.Type,
		Quantity:     t.Quantity,
		BalanceAfter: t.BalanceAfter,
		BatchNumber:  t.BatchNumber,
		ReferenceID:  t.ReferenceID,
		Notes:        t.Notes,
		CreatedAt:    t.CreatedAt.Format(time.RFC3339),
	}
}

// LowStockAlert is a medicine at or below its reorder threshold.
type LowStockAlert struct {
	MedicineID        string  `json:"medicine_id"`
	MedicineName      string  `json:"medicine_name"`
	Unit              string  `json:"unit"`
	StockQty          float64 `json:"stock_qty"`
	LowStockThreshold float64 `json:"low_stock_threshold"`
	ReorderLevel      float64 `json:"reorder_level"`
	OutOfStock        bool    `json:"out_of_stock"`
}

// ExpiryAlert is a batch that is expired or expiring soon.
type ExpiryAlert struct {
	MedicineID     string  `json:"medicine_id"`
	MedicineName   string  `json:"medicine_name"`
	BatchID        string  `json:"batch_id"`
	BatchNumber    string  `json:"batch_number"`
	ExpiryDate     string  `json:"expiry_date"`
	RemainingQty   float64 `json:"remaining_qty"`
	DaysToExpiry   int     `json:"days_to_expiry"`
	AlreadyExpired bool    `json:"already_expired"`
}

// StockAlertsResponse bundles every pharmacy alert category.
type StockAlertsResponse struct {
	OutOfStock []LowStockAlert `json:"out_of_stock"`
	LowStock   []LowStockAlert `json:"low_stock"`
	Expired    []ExpiryAlert   `json:"expired"`
	NearExpiry []ExpiryAlert   `json:"near_expiry"`
}

func toLowStockAlert(m *models.Medicine) LowStockAlert {
	return LowStockAlert{
		MedicineID:        m.ID.String(),
		MedicineName:      m.Name,
		Unit:              m.Unit,
		StockQty:          m.StockQty,
		LowStockThreshold: m.LowStockThreshold,
		ReorderLevel:      m.ReorderLevel,
		OutOfStock:        m.StockQty <= 0.001,
	}
}

func toExpiryAlert(b *models.MedicineBatch, now time.Time) ExpiryAlert {
	days := 0
	expired := false
	if b.ExpiryDate != nil {
		days = int(b.ExpiryDate.Sub(now).Hours() / 24)
		expired = !b.ExpiryDate.After(now)
	}
	return ExpiryAlert{
		MedicineID:     b.MedicineID.String(),
		MedicineName:   b.Medicine.Name,
		BatchID:        b.ID.String(),
		BatchNumber:    b.BatchNumber,
		ExpiryDate:     b.ExpiryDate.Format("2006-01-02"),
		RemainingQty:   b.RemainingQty,
		DaysToExpiry:   days,
		AlreadyExpired: expired,
	}
}
