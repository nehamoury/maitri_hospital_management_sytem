package pharmacy

import (
	"errors"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

func dateOrZeroLayout(s, layout string) (*time.Time, error) {
	if s == "" {
		return nil, nil
	}
	t, err := time.Parse(layout, s)
	if err != nil {
		return nil, err
	}
	return &t, nil
}

// ---- Suppliers ----

func (s *service) CreateSupplier(req CreateSupplierRequest) (*models.Supplier, error) {
	sup := &models.Supplier{
		Name:             req.Name,
		ContactPerson:    req.ContactPerson,
		Phone:            req.Phone,
		Email:            req.Email,
		Address:          req.Address,
		GSTIN:            req.GSTIN,
		PaymentTermsDays: req.PaymentTermsDays,
		Notes:            req.Notes,
		IsActive:         true,
	}
	if err := s.repo.CreateSupplier(sup); err != nil {
		return nil, err
	}
	return s.repo.FindSupplierByID(sup.ID)
}

func (s *service) ListSuppliers(search string) ([]models.Supplier, error) {
	return s.repo.ListSuppliers(search)
}

func (s *service) GetSupplier(id uuid.UUID) (*models.Supplier, error) {
	return s.repo.FindSupplierByID(id)
}

func (s *service) UpdateSupplier(id uuid.UUID, req UpdateSupplierRequest) (*models.Supplier, error) {
	sup, err := s.repo.FindSupplierByID(id)
	if err != nil {
		return nil, err
	}
	sup.Name = req.Name
	sup.ContactPerson = req.ContactPerson
	sup.Phone = req.Phone
	sup.Email = req.Email
	sup.Address = req.Address
	sup.GSTIN = req.GSTIN
	sup.PaymentTermsDays = req.PaymentTermsDays
	sup.Notes = req.Notes
	if req.IsActive != nil {
		sup.IsActive = *req.IsActive
	}
	if err := s.repo.UpdateSupplier(sup); err != nil {
		return nil, err
	}
	return s.repo.FindSupplierByID(id)
}

// ---- Batch-wise inventory ----

func (s *service) GetMedicineBatches(id uuid.UUID) ([]models.MedicineBatch, error) {
	return s.repo.ListMedicineBatches(id)
}

// ---- Purchasing ----

// CreatePurchase builds a DRAFT invoice from the request, resolving each
// medicine's default pack size and converting purchase-unit quantities into
// base units. Drafts never touch stock; finalizing does (see FinalizePurchase).
func (s *service) CreatePurchase(req CreatePurchaseRequest, userID uuid.UUID) (*models.PurchaseInvoice, error) {
	supplierID, err := uuid.Parse(req.SupplierID)
	if err != nil {
		return nil, errors.New("invalid supplier id")
	}
	invDate, err := dateOrZeroLayout(req.InvoiceDate, "2006-01-02")
	if err != nil {
		return nil, errors.New("invoice_date must be YYYY-MM-DD")
	}
	if invDate == nil {
		now := time.Now()
		invDate = &now
	}
	purDate, err := dateOrZeroLayout(req.PurchaseDate, "2006-01-02")
	if err != nil {
		return nil, errors.New("purchase_date must be YYYY-MM-DD")
	}

	inv, items, err := s.buildPurchase(req, supplierID, *invDate, purDate, userID)
	if err != nil {
		return nil, err
	}
	if err := s.repo.CreatePurchase(inv, items); err != nil {
		return nil, err
	}
	return s.repo.FindPurchaseWithItems(inv.ID)
}

func (s *service) UpdatePurchase(id uuid.UUID, req CreatePurchaseRequest) (*models.PurchaseInvoice, error) {
	existing, err := s.repo.FindPurchaseWithItems(id)
	if err != nil {
		return nil, err
	}
	supplierID, err := uuid.Parse(req.SupplierID)
	if err != nil {
		return nil, errors.New("invalid supplier id")
	}
	invDate, err := dateOrZeroLayout(req.InvoiceDate, "2006-01-02")
	if err != nil {
		return nil, errors.New("invoice_date must be YYYY-MM-DD")
	}
	if invDate == nil {
		invDate = &existing.InvoiceDate
	}
	purDate, err := dateOrZeroLayout(req.PurchaseDate, "2006-01-02")
	if err != nil {
		return nil, errors.New("purchase_date must be YYYY-MM-DD")
	}

	inv, items, err := s.buildPurchase(req, supplierID, *invDate, purDate, existing.CreatedByUserID)
	if err != nil {
		return nil, err
	}
	inv.ID = id
	if err := s.repo.UpdatePurchase(id, inv, items); err != nil {
		return nil, err
	}
	return s.repo.FindPurchaseWithItems(id)
}

// buildPurchase resolves medicines, converts units and computes all financial
// totals for the header and lines.
func (s *service) buildPurchase(req CreatePurchaseRequest, supplierID uuid.UUID, invDate time.Time, purDate *time.Time, userID uuid.UUID) (*models.PurchaseInvoice, []models.PurchaseInvoiceItem, error) {
	if len(req.Items) == 0 {
		return nil, nil, errors.New("purchase must have at least one item")
	}

	items := make([]models.PurchaseInvoiceItem, 0, len(req.Items))
	var subtotal, itemDiscount, itemTax float64

	for _, in := range req.Items {
		medID, err := uuid.Parse(in.MedicineID)
		if err != nil {
			return nil, nil, errors.New("invalid medicine id")
		}
		med, err := s.repo.FindMedicineByID(medID)
		if err != nil {
			return nil, nil, errors.New("medicine not found: " + in.MedicineID)
		}

		packSize := in.PackSize
		if packSize <= 0 {
			packSize = med.PackSize
		}
		if packSize <= 0 {
			packSize = 1
		}

		baseUnits := in.PurchaseQty * float64(packSize)
		if baseUnits <= 0 {
			return nil, nil, errors.New("purchase quantity must be greater than zero")
		}

		received := in.ReceivedBaseUnits
		if received <= 0 {
			received = baseUnits
		}

		// Cost per base unit: explicit override wins, else derive from the
		// per-purchase-unit rate divided by pack size.
		unitCost := 0.0
		if in.UnitCostPerBase != nil {
			unitCost = *in.UnitCostPerBase
		} else if in.PurchaseRatePerUnit > 0 {
			unitCost = in.PurchaseRatePerUnit / float64(packSize)
		}
		unitCost = roundCost(unitCost)

		goods := roundMoney(in.PurchaseRatePerUnit * in.PurchaseQty)
		lineTotal := roundMoney(goods - in.Discount + in.Tax)

		expiry, err := dateOrZeroLayout(in.ExpiryDate, "2006-01-02")
		if err != nil {
			return nil, nil, errors.New("expiry_date must be YYYY-MM-DD")
		}

		purchaseUnit := in.PurchaseUnit
		if purchaseUnit == "" {
			purchaseUnit = med.PurchaseUnit
		}

		items = append(items, models.PurchaseInvoiceItem{
			MedicineID:          medID,
			BatchNumber:         in.BatchNumber,
			ExpiryDate:          expiry,
			PurchaseUnit:        purchaseUnit,
			PurchaseQty:         in.PurchaseQty,
			PackSize:            packSize,
			BaseUnits:           baseUnits,
			ReceivedBaseUnits:   received,
			UnitCost:            unitCost,
			PurchaseRatePerUnit: in.PurchaseRatePerUnit,
			Discount:            roundMoney(in.Discount),
			Tax:                 roundMoney(in.Tax),
			LineTotal:           lineTotal,
		})

		subtotal += goods
		itemDiscount += in.Discount
		itemTax += in.Tax
	}

	subtotal = roundMoney(subtotal)
	discount := roundMoney(itemDiscount + req.Discount)
	tax := roundMoney(itemTax + req.TaxAmount)
	other := roundMoney(req.OtherCharges)
	total := roundMoney(subtotal - discount + tax + other)
	if total < 0 {
		total = 0
	}
	paid := roundMoney(req.AmountPaid)
	if paid > total {
		paid = total
	}
	outstanding := roundMoney(total - paid)

	paymentMethod := req.PaymentMethod
	if paymentMethod == "" {
		paymentMethod = "CASH"
	}

	inv := &models.PurchaseInvoice{
		SupplierID:      supplierID,
		InvoiceNumber:   req.InvoiceNumber,
		InvoiceDate:     invDate,
		PurchaseDate:    purDate,
		Subtotal:        subtotal,
		Discount:        discount,
		TaxAmount:       tax,
		OtherCharges:    other,
		TotalAmount:     total,
		AmountPaid:      paid,
		Outstanding:     outstanding,
		PaymentMethod:   paymentMethod,
		PaymentStatus:   paymentStatusFor(paid, total),
		Status:          models.PurchaseDraft,
		Notes:           req.Notes,
		CreatedByUserID: userID,
	}
	return inv, items, nil
}

func (s *service) FinalizePurchase(id uuid.UUID, userID uuid.UUID) (*models.PurchaseInvoice, error) {
	return s.repo.FinalizePurchase(id, userID)
}

func (s *service) GetPurchase(id uuid.UUID) (*models.PurchaseInvoice, error) {
	return s.repo.FindPurchaseWithItems(id)
}

func (s *service) ListPurchases(status, supplierID string) ([]models.PurchaseInvoice, error) {
	return s.repo.ListPurchases(status, supplierID)
}
