package pharmacy

import (
	"errors"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// Service contains pharmacy business logic.
type Service interface {
	CreateMedicine(req CreateMedicineRequest) (*models.Medicine, error)
	ListMedicines(search string, lowStock bool, outOfStock bool, nearExpiry bool, expired bool) ([]models.Medicine, error)
	GetMedicine(id uuid.UUID) (*models.Medicine, error)
	UpdateMedicine(id uuid.UUID, req UpdateMedicineRequest) (*models.Medicine, error)
	AdjustStock(id uuid.UUID, req StockAdjustRequest, userID uuid.UUID) (*models.Medicine, error)
	ReceiveIntoBatch(id uuid.UUID, req ReceiveStockRequest, userID uuid.UUID) (*models.MedicineBatch, error)
	ReturnStock(id uuid.UUID, req ReturnStockRequest, userID uuid.UUID) (*models.Medicine, error)
	ListTransactions(id uuid.UUID) ([]models.InventoryTransaction, error)
	Dispense(prescriptionID uuid.UUID, req DispenseRequest, userID uuid.UUID, scope *models.DataScope) (*models.Dispensing, bool, error)

	// Phase 2: suppliers, batch-wise inventory and purchasing.
	CreateSupplier(req CreateSupplierRequest) (*models.Supplier, error)
	ListSuppliers(search string) ([]models.Supplier, error)
	GetSupplier(id uuid.UUID) (*models.Supplier, error)
	UpdateSupplier(id uuid.UUID, req UpdateSupplierRequest) (*models.Supplier, error)
	GetMedicineBatches(id uuid.UUID) ([]models.MedicineBatch, error)

	CreatePurchase(req CreatePurchaseRequest, userID uuid.UUID) (*models.PurchaseInvoice, error)
	UpdatePurchase(id uuid.UUID, req CreatePurchaseRequest) (*models.PurchaseInvoice, error)
	FinalizePurchase(id uuid.UUID, userID uuid.UUID) (*models.PurchaseInvoice, error)
	GetPurchase(id uuid.UUID) (*models.PurchaseInvoice, error)
	ListPurchases(status, supplierID string) ([]models.PurchaseInvoice, error)

	// Phase 5: stock + expiry alerts.
	GetStockAlerts() (*StockAlertsResponse, error)
	AdjustBatch(batchID uuid.UUID, req BatchAdjustRequest, userID uuid.UUID) (*models.MedicineBatch, error)

	// Phase 5: patient returns.
	ReturnDispensing(dispensingID uuid.UUID, req ReturnDispensingRequest, userID uuid.UUID) (*models.Dispensing, bool, error)

	// Phase 5: purchase returns to supplier.
	ReturnPurchaseLine(invoiceID uuid.UUID, req PurchaseReturnRequest, userID uuid.UUID) (*models.PurchaseInvoice, error)

	// IPD medication issues.
	ListIPDOrders(status, admissionID, search string) ([]IPDOrderView, error)
	IssueIPDOrder(req IPDIssueRequest, userID uuid.UUID) (*models.IPDMedicationIssue, bool, error)
	ListIPDIssues(f IPDIssueFilter) ([]models.IPDMedicationIssue, error)
	ReturnIPDIssue(issueID string, req IPDReturnRequest, userID uuid.UUID) (*models.IPDMedicationReturn, bool, error)

	// Dashboard KPIs, dispensing queue and recent activity.
	Dashboard(scope *models.DataScope) (*PharmacyDashboard, error)

	// Patient-scoped dispensing / return history for the patient detail view.
	PatientDispensingHistory(patientID uuid.UUID, scope *models.DataScope) (*PatientDispensingHistoryResponse, error)
}

type service struct {
	repo Repository
}

// NewService builds a Service.
func NewService(repo Repository) Service {
	return &service{repo: repo}
}

// Dashboard returns the pharmacist dashboard snapshot.
func (s *service) Dashboard(scope *models.DataScope) (*PharmacyDashboard, error) {
	return s.repo.Dashboard(scope)
}

func (s *service) CreateMedicine(req CreateMedicineRequest) (*models.Medicine, error) {
	m := &models.Medicine{
		Name:              req.Name,
		GenericName:       req.GenericName,
		BrandName:         req.BrandName,
		Category:          req.Category,
		Manufacturer:      req.Manufacturer,
		MedicineType:      req.MedicineType,
		Strength:          req.Strength,
		DosageForm:        req.DosageForm,
		Formulation:       req.Formulation,
		Unit:              req.Unit,
		StockUnit:         firstNonEmpty(req.StockUnit, req.Unit),
		DispensingUnit:    firstNonEmpty(req.DispensingUnit, req.Unit),
		PurchaseUnit:      req.PurchaseUnit,
		PackSize:          req.PackSize,
		SellingPrice:      req.SellingPrice,
		TaxRate:           req.TaxRate,
		LowStockThreshold: req.LowStockThreshold,
		ReorderLevel:      req.ReorderLevel,
		IsActive:          true,
	}
	if m.PackSize <= 0 {
		m.PackSize = 1
	}
	if req.ExpiryDate != "" {
		if t, err := time.Parse("2006-01-02", req.ExpiryDate); err == nil {
			m.ExpiryDate = &t
		}
	}
	if m.LowStockThreshold == 0 {
		m.LowStockThreshold = 10
	}
	// Opening stock (if any) is received as a single batch through the same
	// finalize path so the ledger stays the source of truth.
	med, err := s.persistMedicine(m)
	if err != nil {
		return nil, err
	}
	if req.StockQty > 0 {
		batchNo := req.BatchNumber
		if batchNo == "" {
			batchNo = "OPENING"
		}
		var expiry *time.Time
		if req.ExpiryDate != "" {
			if t, err := time.Parse("2006-01-02", req.ExpiryDate); err == nil {
				expiry = &t
			}
		}
		if err := s.repo.ReceiveStock(med.ID, req.StockQty, batchNo, expiry, med.PurchasePrice, "OPENING", uuid.Nil); err != nil {
			return nil, err
		}
		return s.repo.FindMedicineByID(med.ID)
	}
	return med, nil
}

// persistMedicine creates the master row, guarding against a duplicate name so
// the unique index surfaces as a clean service error.
func (s *service) persistMedicine(m *models.Medicine) (*models.Medicine, error) {
	if existing, err := s.repo.FindMedicineByUniqueName(m.Name); err == nil && existing != nil {
		return nil, errors.New("a medicine with this name already exists")
	}
	if err := s.repo.CreateMedicine(m); err != nil {
		return nil, err
	}
	return s.repo.FindMedicineByID(m.ID)
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}

func (s *service) ListMedicines(search string, lowStock bool, outOfStock bool, nearExpiry bool, expired bool) ([]models.Medicine, error) {
	return s.repo.FindAllMedicines(search, lowStock, outOfStock, nearExpiry, expired)
}

func (s *service) GetMedicine(id uuid.UUID) (*models.Medicine, error) {
	return s.repo.FindMedicineByID(id)
}

func (s *service) UpdateMedicine(id uuid.UUID, req UpdateMedicineRequest) (*models.Medicine, error) {
	m, err := s.repo.FindMedicineByID(id)
	if err != nil {
		return nil, err
	}
	m.Name = req.Name
	m.GenericName = req.GenericName
	m.BrandName = req.BrandName
	m.Category = req.Category
	m.Manufacturer = req.Manufacturer
	m.MedicineType = req.MedicineType
	m.Strength = req.Strength
	m.DosageForm = req.DosageForm
	m.Formulation = req.Formulation
	m.Unit = req.Unit
	m.StockUnit = firstNonEmpty(req.StockUnit, req.Unit)
	m.DispensingUnit = firstNonEmpty(req.DispensingUnit, req.Unit)
	m.PurchaseUnit = req.PurchaseUnit
	if req.PackSize > 0 {
		m.PackSize = req.PackSize
	}
	m.SellingPrice = req.SellingPrice
	m.TaxRate = req.TaxRate
	m.LowStockThreshold = req.LowStockThreshold
	m.ReorderLevel = req.ReorderLevel
	if req.ExpiryDate != "" {
		if t, err := time.Parse("2006-01-02", req.ExpiryDate); err == nil {
			m.ExpiryDate = &t
		}
	} else {
		m.ExpiryDate = nil
	}
	if req.IsActive != nil {
		m.IsActive = *req.IsActive
	}
	if err := s.repo.UpdateMedicine(m); err != nil {
		return nil, err
	}
	return s.repo.FindMedicineByID(id)
}

func (s *service) AdjustStock(id uuid.UUID, req StockAdjustRequest, userID uuid.UUID) (*models.Medicine, error) {
	m, err := s.repo.FindMedicineByID(id)
	if err != nil {
		return nil, err
	}
	if err := s.repo.AdjustStock(m, req.Quantity, req.BatchNumber, req.Notes, userID); err != nil {
		return nil, err
	}
	return s.repo.FindMedicineByID(id)
}

// ReceiveIntoBatch validates a manual stock receipt and books it into the batch
// ledger. Receipts are additive by definition; removals are corrections and go
// through AdjustBatch instead.
func (s *service) ReceiveIntoBatch(id uuid.UUID, req ReceiveStockRequest, userID uuid.UUID) (*models.MedicineBatch, error) {
	if req.Quantity <= 0 {
		return nil, errors.New("quantity must be greater than zero")
	}
	if strings.TrimSpace(req.BatchNumber) == "" {
		return nil, errors.New("batch number is required")
	}
	return s.repo.ReceiveIntoBatch(id, req, userID)
}

func (s *service) ReturnStock(id uuid.UUID, req ReturnStockRequest, userID uuid.UUID) (*models.Medicine, error) {
	m, err := s.repo.FindMedicineByID(id)
	if err != nil {
		return nil, err
	}
	if err := s.repo.ReturnStock(m, req.Quantity, req.BatchNumber, req.Notes, userID); err != nil {
		return nil, err
	}
	return s.repo.FindMedicineByID(id)
}

func (s *service) ListTransactions(id uuid.UUID) ([]models.InventoryTransaction, error) {
	return s.repo.ListTransactions(id)
}

func (s *service) Dispense(prescriptionID uuid.UUID, req DispenseRequest, userID uuid.UUID, scope *models.DataScope) (*models.Dispensing, bool, error) {
	rx, err := s.repo.FindPrescriptionWithItems(prescriptionID, scope)
	if err != nil {
		return nil, false, err
	}

	// Early lifecycle check for a clear error before touching stock. The
	// repository re-checks under a row lock, so a concurrent cancellation that
	// commits between these two reads is still rejected. Idempotent replays are
	// exempt: a retried request must still return the original dispensing even
	// though the prescription has since become DISPENSED.
	if req.IdempotencyKey == "" {
		switch {
		case rx.Status == models.PrescriptionCancelled:
			return nil, false, ErrPrescriptionCancelled
		case !models.PrescriptionIsDispensable(rx.Status):
			return nil, false, ErrPrescriptionNotVerified
		}
	}

	lines := make([]dispenseLine, 0, len(req.Items))
	for _, in := range req.Items {
		itemID, err := uuid.Parse(in.PrescriptionItemID)
		if err != nil {
			return nil, false, err
		}
		medID, err := uuid.Parse(in.MedicineID)
		if err != nil {
			return nil, false, err
		}
		ln := dispenseLine{PrescriptionItemID: itemID, MedicineID: medID, Qty: float64(in.Quantity)}
		if in.BatchID != "" {
			bid, err := uuid.Parse(in.BatchID)
			if err != nil {
				return nil, false, err
			}
			ln.BatchID = &bid
		}
		lines = append(lines, ln)
	}

	opts := dispenseOptions{
		IdempotencyKey: req.IdempotencyKey,
		PaymentMethod:  req.PaymentMethod,
		AmountPaid:     req.AmountPaid,
		Discount:       req.Discount,
		Notes:          req.Notes,
	}

	disp, duplicate, err := s.repo.CreateDispensing(rx, lines, opts, userID)
	if err != nil {
		return nil, false, err
	}
	return disp, duplicate, nil
}
