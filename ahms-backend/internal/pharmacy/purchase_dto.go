package pharmacy

import (
	"time"

	"github.com/ahms/backend/internal/models"
)

// ---- Supplier DTOs ----

type CreateSupplierRequest struct {
	Name             string `json:"name" binding:"required,min=2,max=200"`
	ContactPerson    string `json:"contact_person" binding:"max=150"`
	Phone            string `json:"phone" binding:"max=30"`
	Email            string `json:"email" binding:"max=150"`
	Address          string `json:"address"`
	GSTIN            string `json:"gstin" binding:"max=20"`
	PaymentTermsDays int    `json:"payment_terms_days" binding:"gte=0"`
	Notes            string `json:"notes"`
}

type UpdateSupplierRequest struct {
	CreateSupplierRequest
	IsActive *bool `json:"is_active"`
}

type SupplierResponse struct {
	ID               string `json:"id"`
	Name             string `json:"name"`
	ContactPerson    string `json:"contact_person"`
	Phone            string `json:"phone"`
	Email            string `json:"email"`
	Address          string `json:"address"`
	GSTIN            string `json:"gstin"`
	PaymentTermsDays int    `json:"payment_terms_days"`
	IsActive         bool   `json:"is_active"`
	Notes            string `json:"notes"`
	CreatedAt        string `json:"created_at"`
}

func toSupplierResponse(s *models.Supplier) SupplierResponse {
	return SupplierResponse{
		ID:               s.ID.String(),
		Name:             s.Name,
		ContactPerson:    s.ContactPerson,
		Phone:            s.Phone,
		Email:            s.Email,
		Address:          s.Address,
		GSTIN:            s.GSTIN,
		PaymentTermsDays: s.PaymentTermsDays,
		IsActive:         s.IsActive,
		Notes:            s.Notes,
		CreatedAt:        s.CreatedAt.Format(time.RFC3339),
	}
}

// ---- Batch DTOs ----

type BatchResponse struct {
	ID            string   `json:"id"`
	MedicineID    string   `json:"medicine_id"`
	MedicineName  string   `json:"medicine_name"`
	BatchNumber   string   `json:"batch_number"`
	ExpiryDate    string   `json:"expiry_date"`
	PurchasePrice float64  `json:"purchase_price"`
	SellingPrice  *float64 `json:"selling_price,omitempty"`
	SupplierID    string   `json:"supplier_id,omitempty"`
	Notes         string   `json:"notes,omitempty"`
	ReceivedQty   float64  `json:"received_qty"`
	RemainingQty  float64  `json:"remaining_qty"`
	Status        string   `json:"status"`
	IsExpired     bool     `json:"is_expired"`
	NearExpiry    bool     `json:"near_expiry"`
	Dispensable   bool     `json:"dispensable"`
}

func toBatchResponse(b *models.MedicineBatch) BatchResponse {
	expiry := ""
	isExpired := false
	nearExpiry := false
	now := time.Now()
	if b.ExpiryDate != nil {
		expiry = b.ExpiryDate.Format("2006-01-02")
		isExpired = !b.ExpiryDate.After(now)
		nearExpiry = !isExpired && b.ExpiryDate.Before(now.AddDate(0, 3, 0))
	}
	supplierID := ""
	if b.SupplierID != nil {
		supplierID = b.SupplierID.String()
	}
	return BatchResponse{
		ID:            b.ID.String(),
		MedicineID:    b.MedicineID.String(),
		MedicineName:  b.Medicine.Name,
		BatchNumber:   b.BatchNumber,
		ExpiryDate:    expiry,
		PurchasePrice: b.PurchasePrice,
		SellingPrice:  b.SellingPrice,
		SupplierID:    supplierID,
		Notes:         b.Notes,
		ReceivedQty:   b.ReceivedQty,
		RemainingQty:  b.RemainingQty,
		Status:        b.Status,
		IsExpired:     isExpired,
		NearExpiry:    nearExpiry,
		Dispensable:   b.IsDispensable(now),
	}
}

// ---- Purchase DTOs ----

// PurchaseItemRequest is one medicine line on a purchase invoice. Quantities
// are in the purchase unit; the backend converts to base units via PackSize.
type PurchaseItemRequest struct {
	MedicineID          string   `json:"medicine_id" binding:"required"`
	BatchNumber         string   `json:"batch_number" binding:"required,max=100"`
	ExpiryDate          string   `json:"expiry_date"` // YYYY-MM-DD
	PurchaseUnit        string   `json:"purchase_unit" binding:"max=20"`
	PurchaseQty         float64  `json:"purchase_qty" binding:"required,gt=0"`
	PackSize            int      `json:"pack_size" binding:"gte=0"`
	PurchaseRatePerUnit float64  `json:"purchase_rate_per_unit" binding:"gte=0"`
	UnitCostPerBase     *float64 `json:"unit_cost_per_base"`
	ReceivedBaseUnits   float64  `json:"received_base_units" binding:"gte=0"`
	Discount            float64  `json:"discount" binding:"gte=0"`
	Tax                 float64  `json:"tax" binding:"gte=0"`
}

type CreatePurchaseRequest struct {
	SupplierID    string                `json:"supplier_id" binding:"required"`
	InvoiceNumber string                `json:"invoice_number" binding:"required,max=60"`
	InvoiceDate   string                `json:"invoice_date"` // YYYY-MM-DD
	PurchaseDate  string                `json:"purchase_date"`
	Discount      float64               `json:"discount" binding:"gte=0"`
	TaxAmount     float64               `json:"tax_amount" binding:"gte=0"`
	OtherCharges  float64               `json:"other_charges" binding:"gte=0"`
	AmountPaid    float64               `json:"amount_paid" binding:"gte=0"`
	PaymentMethod string                `json:"payment_method" binding:"max=20"`
	Notes         string                `json:"notes"`
	Items         []PurchaseItemRequest `json:"items" binding:"required,min=1,dive"`
}

type PurchaseItemResponse struct {
	ID                  string  `json:"id"`
	MedicineID          string  `json:"medicine_id"`
	MedicineName        string  `json:"medicine_name"`
	BatchNumber         string  `json:"batch_number"`
	ExpiryDate          string  `json:"expiry_date"`
	PurchaseUnit        string  `json:"purchase_unit"`
	PurchaseQty         float64 `json:"purchase_qty"`
	PackSize            int     `json:"pack_size"`
	BaseUnits           float64 `json:"base_units"`
	ReceivedBaseUnits   float64 `json:"received_base_units"`
	UnitCost            float64 `json:"unit_cost"`
	PurchaseRatePerUnit float64 `json:"purchase_rate_per_unit"`
	Discount            float64 `json:"discount"`
	Tax                 float64 `json:"tax"`
	LineTotal           float64 `json:"line_total"`
}

type PurchaseResponse struct {
	ID            string                 `json:"id"`
	SupplierID    string                 `json:"supplier_id"`
	SupplierName  string                 `json:"supplier_name"`
	InvoiceNumber string                 `json:"invoice_number"`
	InvoiceDate   string                 `json:"invoice_date"`
	PurchaseDate  string                 `json:"purchase_date"`
	Subtotal      float64                `json:"subtotal"`
	Discount      float64                `json:"discount"`
	TaxAmount     float64                `json:"tax_amount"`
	OtherCharges  float64                `json:"other_charges"`
	TotalAmount   float64                `json:"total_amount"`
	AmountPaid    float64                `json:"amount_paid"`
	Outstanding   float64                `json:"outstanding"`
	ReturnAmount  float64                `json:"return_amount"`
	PaymentMethod string                 `json:"payment_method"`
	PaymentStatus string                 `json:"payment_status"`
	Status        string                 `json:"status"`
	FinalizedAt   string                 `json:"finalized_at"`
	Notes         string                 `json:"notes"`
	Items         []PurchaseItemResponse `json:"items"`
}

func toPurchaseResponse(inv *models.PurchaseInvoice) PurchaseResponse {
	resp := PurchaseResponse{
		ID:            inv.ID.String(),
		SupplierID:    inv.SupplierID.String(),
		SupplierName:  inv.Supplier.Name,
		InvoiceNumber: inv.InvoiceNumber,
		InvoiceDate:   inv.InvoiceDate.Format("2006-01-02"),
		Subtotal:      inv.Subtotal,
		Discount:      inv.Discount,
		TaxAmount:     inv.TaxAmount,
		OtherCharges:  inv.OtherCharges,
		TotalAmount:   inv.TotalAmount,
		AmountPaid:    inv.AmountPaid,
		Outstanding:   inv.Outstanding,
		ReturnAmount:  inv.ReturnAmount,
		PaymentMethod: inv.PaymentMethod,
		PaymentStatus: inv.PaymentStatus,
		Status:        inv.Status,
		Notes:         inv.Notes,
		Items:         make([]PurchaseItemResponse, 0),
	}
	if inv.PurchaseDate != nil {
		resp.PurchaseDate = inv.PurchaseDate.Format("2006-01-02")
	}
	if inv.FinalizedAt != nil {
		resp.FinalizedAt = inv.FinalizedAt.Format(time.RFC3339)
	}
	for i := range inv.Items {
		it := &inv.Items[i]
		expiry := ""
		if it.ExpiryDate != nil {
			expiry = it.ExpiryDate.Format("2006-01-02")
		}
		resp.Items = append(resp.Items, PurchaseItemResponse{
			ID:                  it.ID.String(),
			MedicineID:          it.MedicineID.String(),
			MedicineName:        it.Medicine.Name,
			BatchNumber:         it.BatchNumber,
			ExpiryDate:          expiry,
			PurchaseUnit:        it.PurchaseUnit,
			PurchaseQty:         it.PurchaseQty,
			PackSize:            it.PackSize,
			BaseUnits:           it.BaseUnits,
			ReceivedBaseUnits:   it.ReceivedBaseUnits,
			UnitCost:            it.UnitCost,
			PurchaseRatePerUnit: it.PurchaseRatePerUnit,
			Discount:            it.Discount,
			Tax:                 it.Tax,
			LineTotal:           it.LineTotal,
		})
	}
	return resp
}
