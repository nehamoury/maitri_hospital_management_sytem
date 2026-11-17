package pharmacy

import (
	"errors"
	"testing"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

type fakeRepo struct {
	medicine          *models.Medicine
	prescription      *models.Prescription
	purchase          *models.PurchaseInvoice
	supplier          *models.Supplier
	dispenseLines     []dispenseLine
	dispenseOpts      dispenseOptions
	dispenseCalled    bool
	dispenseDuplicate bool
	dispenseErr       error
	insufficient      bool
	notFound          bool
	expiredBatches    []models.MedicineBatch
	nearExpiryBatches []models.MedicineBatch
	adjustBatch       *models.MedicineBatch
	adjustErr         error
	lastAdjustQty     float64
	lastAdjustKind    string
	lastAdjustReason  string
	returned          *models.Dispensing
	returnErr         error
	returnDuplicate   bool
	lastReturnReason  string
	purchaseReturnErr error
	lastPurchaseRet   PurchaseReturnRequest
}

func (f *fakeRepo) CreateMedicine(m *models.Medicine) error {
	m.ID = uuid.New()
	f.medicine = m
	return nil
}

func (f *fakeRepo) FindAllMedicines(search string, lowStock bool, outOfStock bool, nearExpiry bool, expired bool) ([]models.Medicine, error) {
	return nil, nil
}

func (f *fakeRepo) FindMedicineByID(id uuid.UUID) (*models.Medicine, error) {
	if f.notFound || f.medicine == nil {
		return nil, ErrNotFound
	}
	return f.medicine, nil
}

func (f *fakeRepo) UpdateMedicine(m *models.Medicine) error {
	f.medicine = m
	return nil
}

func (f *fakeRepo) AdjustStock(m *models.Medicine, qty float64, batchNumber string, notes string, userID uuid.UUID) error {
	if f.insufficient && m.StockQty+qty < 0 {
		return ErrInsufficientStock
	}
	f.medicine.StockQty += qty
	return nil
}

func (f *fakeRepo) ReceiveIntoBatch(medicineID uuid.UUID, req ReceiveStockRequest, userID uuid.UUID) (*models.MedicineBatch, error) {
	return &models.MedicineBatch{
		BaseModel:    models.BaseModel{ID: uuid.New()},
		MedicineID:   medicineID,
		BatchNumber:  req.BatchNumber,
		ReceivedQty:  req.Quantity,
		RemainingQty: req.Quantity,
		Status:       models.BatchActive,
	}, nil
}

func (f *fakeRepo) FindPrescriptionWithItems(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	if f.prescription == nil {
		return nil, ErrNotFound
	}
	return f.prescription, nil
}

func (f *fakeRepo) CreateDispensing(rx *models.Prescription, lines []dispenseLine, opts dispenseOptions, userID uuid.UUID) (*models.Dispensing, bool, error) {
	f.dispenseCalled = true
	if f.dispenseErr != nil {
		return nil, false, f.dispenseErr
	}
	if f.insufficient {
		return nil, false, ErrInsufficientStock
	}
	f.dispenseLines = lines
	f.dispenseOpts = opts
	if f.dispenseDuplicate {
		return &models.Dispensing{
			BaseModel:      models.BaseModel{ID: uuid.New()},
			PrescriptionID: rx.ID,
			Status:         models.DispensingCompleted,
			Prescription:   *rx,
		}, true, nil
	}
	rx.Status = models.PrescriptionDispensed
	disp := &models.Dispensing{
		BaseModel:      models.BaseModel{ID: uuid.New()},
		PrescriptionID: rx.ID,
		Status:         models.DispensingCompleted,
		Prescription:   *rx,
	}
	for _, ln := range lines {
		disp.Items = append(disp.Items, models.DispensingItem{
			BaseModel:          models.BaseModel{ID: uuid.New()},
			PrescriptionItemID: ln.PrescriptionItemID,
			MedicineID:         ln.MedicineID,
			DispensedQty:       ln.Qty,
		})
	}
	return disp, false, nil
}

func (f *fakeRepo) FindDoctorOrStaffRoleName(userID uuid.UUID) (string, error) { return "", nil }

func (f *fakeRepo) ReturnStock(m *models.Medicine, qty float64, batchNumber string, notes string, userID uuid.UUID) error {
	f.medicine.StockQty += qty
	return nil
}

func (f *fakeRepo) ListTransactions(medicineID uuid.UUID) ([]models.InventoryTransaction, error) {
	return nil, nil
}

// ---- Phase 2 stubs ----

func (f *fakeRepo) CreateSupplier(s *models.Supplier) error {
	s.ID = uuid.New()
	f.supplier = s
	return nil
}
func (f *fakeRepo) ListSuppliers(search string) ([]models.Supplier, error) { return nil, nil }
func (f *fakeRepo) FindSupplierByID(id uuid.UUID) (*models.Supplier, error) {
	if f.supplier == nil {
		return nil, ErrSupplierNotFound
	}
	return f.supplier, nil
}
func (f *fakeRepo) UpdateSupplier(s *models.Supplier) error { f.supplier = s; return nil }

func (f *fakeRepo) ListMedicineBatches(medicineID uuid.UUID) ([]models.MedicineBatch, error) {
	return nil, nil
}

func (f *fakeRepo) FindLowStockMedicines() ([]models.Medicine, error) {
	if f.medicine != nil {
		return []models.Medicine{*f.medicine}, nil
	}
	return nil, nil
}

func (f *fakeRepo) FindExpiringBatches(now time.Time) ([]models.MedicineBatch, []models.MedicineBatch, error) {
	return f.expiredBatches, f.nearExpiryBatches, nil
}

func (f *fakeRepo) AdjustBatch(batchID uuid.UUID, qty float64, reason, kind string, userID uuid.UUID) (*models.MedicineBatch, error) {
	f.lastAdjustQty = qty
	f.lastAdjustKind = kind
	f.lastAdjustReason = reason
	if f.adjustErr != nil {
		return nil, f.adjustErr
	}
	if f.adjustBatch == nil {
		return nil, ErrBatchNotFound
	}
	return f.adjustBatch, nil
}

func (f *fakeRepo) ReturnDispensing(dispensingID uuid.UUID, reason string, userID uuid.UUID) (*models.Dispensing, bool, error) {
	f.lastReturnReason = reason
	if f.returnErr != nil {
		return nil, false, f.returnErr
	}
	if f.returned != nil {
		return f.returned, f.returnDuplicate, nil
	}
	return &models.Dispensing{BaseModel: models.BaseModel{ID: dispensingID}, Status: models.DispensingReversed}, false, nil
}

func (f *fakeRepo) ReturnPurchaseLine(invoiceID uuid.UUID, req PurchaseReturnRequest, userID uuid.UUID) (*models.PurchaseInvoice, error) {
	f.lastPurchaseRet = req
	if f.purchaseReturnErr != nil {
		return nil, f.purchaseReturnErr
	}
	if f.purchase != nil {
		return f.purchase, nil
	}
	return &models.PurchaseInvoice{BaseModel: models.BaseModel{ID: invoiceID}}, nil
}

// IPD medication issue stubs.
func (f *fakeRepo) ListIPDOrders(status, admissionID, search string) ([]IPDOrderView, error) {
	return nil, nil
}
func (f *fakeRepo) FindIPDOrderByID(id uuid.UUID) (*models.IPDMedicationOrder, error) {
	return nil, ErrNotFound
}
func (f *fakeRepo) CreateIPDIssue(orderID uuid.UUID, qty float64, batchID *uuid.UUID, idempotencyKey, notes string, userID uuid.UUID) (*models.IPDMedicationIssue, bool, error) {
	return nil, false, ErrNotFound
}
func (f *fakeRepo) FindIPDIssueByID(id uuid.UUID) (*models.IPDMedicationIssue, error) {
	return nil, ErrNotFound
}
func (f *fakeRepo) ListIPDIssues(flt IPDIssueFilter) ([]models.IPDMedicationIssue, error) {
	return nil, nil
}
func (f *fakeRepo) FindIPDIssueItemByID(id uuid.UUID) (*models.IPDMedicationIssueItem, error) {
	return nil, ErrNotFound
}
func (f *fakeRepo) SumIPDReturnedQty(itemID uuid.UUID) (float64, error) {
	return 0, nil
}
func (f *fakeRepo) ReturnIPDIssue(issueID, itemID uuid.UUID, qty float64, reason string, restockable bool, idempotencyKey string, userID uuid.UUID) (*models.IPDMedicationReturn, bool, error) {
	return nil, false, ErrNotFound
}

func (f *fakeRepo) FindMedicineByUniqueName(name string) (*models.Medicine, error) {
	if f.medicine != nil && f.medicine.Name == name {
		return f.medicine, nil
	}
	return nil, ErrNotFound
}

func (f *fakeRepo) ReceiveStock(medicineID uuid.UUID, qty float64, batchNumber string, expiry *time.Time, unitCost float64, reference string, userID uuid.UUID) error {
	if f.medicine != nil {
		f.medicine.StockQty += qty
	}
	return nil
}

func (f *fakeRepo) CreatePurchase(inv *models.PurchaseInvoice, items []models.PurchaseInvoiceItem) error {
	inv.ID = uuid.New()
	inv.Status = models.PurchaseDraft
	inv.Items = items
	f.purchase = inv
	return nil
}

func (f *fakeRepo) UpdatePurchase(id uuid.UUID, inv *models.PurchaseInvoice, items []models.PurchaseInvoiceItem) error {
	inv.ID = id
	inv.Status = models.PurchaseDraft
	inv.Items = items
	f.purchase = inv
	return nil
}

func (f *fakeRepo) FindPurchaseWithItems(id uuid.UUID) (*models.PurchaseInvoice, error) {
	if f.purchase == nil {
		return nil, ErrPurchaseNotFound
	}
	return f.purchase, nil
}

func (f *fakeRepo) ListPurchases(status, supplierID string) ([]models.PurchaseInvoice, error) {
	return nil, nil
}

func (f *fakeRepo) FinalizePurchase(id uuid.UUID, userID uuid.UUID) (*models.PurchaseInvoice, error) {
	if f.purchase == nil {
		return nil, ErrPurchaseNotFound
	}
	if f.purchase.Status != models.PurchaseDraft {
		return nil, ErrPurchaseNotDraft
	}
	f.purchase.Status = models.PurchaseFinalized
	return f.purchase, nil
}

// Dashboard is only exercised by the SQL repository; the fake returns an
// empty snapshot so service tests can construct a Service.
func (f *fakeRepo) Dashboard(scope *models.DataScope) (*PharmacyDashboard, error) {
	return &PharmacyDashboard{}, nil
}

func (f *fakeRepo) PatientDispensingHistory(patientID uuid.UUID, scope *models.DataScope) (*PatientDispensingHistoryResponse, error) {
	return &PatientDispensingHistoryResponse{PatientID: patientID.String()}, nil
}

func newTestService(f *fakeRepo) Service {
	return NewService(f)
}

func TestCreateMedicineDefaultsThreshold(t *testing.T) {
	repo := &fakeRepo{}
	svc := newTestService(repo)

	m, err := svc.CreateMedicine(CreateMedicineRequest{Name: "Chyawanprash"})
	if err != nil {
		t.Fatalf("create should succeed, got %v", err)
	}
	if m.LowStockThreshold != 10 {
		t.Fatalf("expected default threshold 10, got %v", m.LowStockThreshold)
	}
	if !m.IsActive {
		t.Fatal("new medicine should be active by default")
	}
}

func TestAdjustStockHappyPath(t *testing.T) {
	repo := &fakeRepo{medicine: &models.Medicine{BaseModel: models.BaseModel{ID: uuid.New()}, StockQty: 50}}
	svc := newTestService(repo)

	m, err := svc.AdjustStock(repo.medicine.ID, StockAdjustRequest{Quantity: 100}, uuid.New())
	if err != nil {
		t.Fatalf("adjust should succeed, got %v", err)
	}
	if m.StockQty != 150 {
		t.Fatalf("expected stock 150, got %v", m.StockQty)
	}
}

func TestAdjustStockRejectsNegativeBalance(t *testing.T) {
	repo := &fakeRepo{medicine: &models.Medicine{BaseModel: models.BaseModel{ID: uuid.New()}, StockQty: 10}, insufficient: true}
	svc := newTestService(repo)

	_, err := svc.AdjustStock(repo.medicine.ID, StockAdjustRequest{Quantity: -50}, uuid.New())
	if !errors.Is(err, ErrInsufficientStock) {
		t.Fatalf("expected ErrInsufficientStock, got %v", err)
	}
}

func TestDispenseHappyPath(t *testing.T) {
	item := models.PrescriptionItem{BaseModel: models.BaseModel{ID: uuid.New()}, Medicine: "Chyawanprash", Quantity: 30}
	rx := &models.Prescription{
		BaseModel: models.BaseModel{ID: uuid.New()},
		Status:    models.PrescriptionVerified,
		Items:     []models.PrescriptionItem{item},
	}
	repo := &fakeRepo{prescription: rx}
	svc := newTestService(repo)

	medID := uuid.New()
	disp, duplicate, err := svc.Dispense(rx.ID, DispenseRequest{
		Items: []DispenseItem{
			{PrescriptionItemID: item.ID.String(), Quantity: 30, MedicineID: medID.String()},
		},
	}, uuid.New(), nil)

	if err != nil {
		t.Fatalf("dispense should succeed, got %v", err)
	}
	if duplicate {
		t.Fatal("first dispense should not be a duplicate")
	}
	if disp.Status != models.DispensingCompleted {
		t.Fatalf("expected COMPLETED dispensing, got %s", disp.Status)
	}
	if len(repo.dispenseLines) != 1 || repo.dispenseLines[0].MedicineID != medID {
		t.Fatal("dispense line should carry the linked medicine id")
	}
	if repo.dispenseLines[0].Qty != 30 {
		t.Fatalf("expected qty 30, got %v", repo.dispenseLines[0].Qty)
	}
}

func TestDispenseRejectsInsufficientStock(t *testing.T) {
	item := models.PrescriptionItem{BaseModel: models.BaseModel{ID: uuid.New()}, Medicine: "Triphala", Quantity: 12}
	rx := &models.Prescription{
		BaseModel: models.BaseModel{ID: uuid.New()},
		Status:    models.PrescriptionVerified,
		Items:     []models.PrescriptionItem{item},
	}
	repo := &fakeRepo{prescription: rx, insufficient: true}
	svc := newTestService(repo)

	_, _, err := svc.Dispense(rx.ID, DispenseRequest{
		Items: []DispenseItem{
			{PrescriptionItemID: item.ID.String(), Quantity: 12, MedicineID: uuid.NewString()},
		},
	}, uuid.New(), nil)

	if !errors.Is(err, ErrInsufficientStock) {
		t.Fatalf("expected ErrInsufficientStock, got %v", err)
	}
}

func TestDispenseRejectsInvalidItemID(t *testing.T) {
	rx := &models.Prescription{
		BaseModel: models.BaseModel{ID: uuid.New()},
		Status:    models.PrescriptionVerified,
		Items:     []models.PrescriptionItem{{BaseModel: models.BaseModel{ID: uuid.New()}, Quantity: 10}},
	}
	repo := &fakeRepo{prescription: rx}
	svc := newTestService(repo)

	_, _, err := svc.Dispense(rx.ID, DispenseRequest{
		Items: []DispenseItem{{PrescriptionItemID: "not-a-uuid", Quantity: 10}},
	}, uuid.New(), nil)

	if err == nil {
		t.Fatal("invalid item id must return an error")
	}
}

func TestDispenseRejectsMissingPrescription(t *testing.T) {
	repo := &fakeRepo{}
	svc := newTestService(repo)

	_, _, err := svc.Dispense(uuid.New(), DispenseRequest{
		Items: []DispenseItem{{PrescriptionItemID: uuid.NewString(), Quantity: 1}},
	}, uuid.New(), nil)

	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestDispenseRejectsUnverifiedPrescription(t *testing.T) {
	item := models.PrescriptionItem{BaseModel: models.BaseModel{ID: uuid.New()}, Quantity: 10}
	rx := &models.Prescription{
		BaseModel: models.BaseModel{ID: uuid.New()},
		Status:    models.PrescriptionPrescribed,
		Items:     []models.PrescriptionItem{item},
	}
	repo := &fakeRepo{prescription: rx}
	svc := newTestService(repo)

	_, _, err := svc.Dispense(rx.ID, DispenseRequest{
		Items: []DispenseItem{{PrescriptionItemID: item.ID.String(), Quantity: 10, MedicineID: uuid.NewString()}},
	}, uuid.New(), nil)

	if !errors.Is(err, ErrPrescriptionNotVerified) {
		t.Fatalf("expected ErrPrescriptionNotVerified, got %v", err)
	}
	if repo.dispenseCalled {
		t.Fatal("no stock movement may happen for an unverified prescription")
	}
}

func TestDispenseRejectsCancelledPrescription(t *testing.T) {
	item := models.PrescriptionItem{BaseModel: models.BaseModel{ID: uuid.New()}, Quantity: 10}
	rx := &models.Prescription{
		BaseModel: models.BaseModel{ID: uuid.New()},
		Status:    models.PrescriptionCancelled,
		Items:     []models.PrescriptionItem{item},
	}
	repo := &fakeRepo{prescription: rx}
	svc := newTestService(repo)

	_, _, err := svc.Dispense(rx.ID, DispenseRequest{
		Items: []DispenseItem{{PrescriptionItemID: item.ID.String(), Quantity: 10, MedicineID: uuid.NewString()}},
	}, uuid.New(), nil)

	if !errors.Is(err, ErrPrescriptionCancelled) {
		t.Fatalf("expected ErrPrescriptionCancelled, got %v", err)
	}
	if repo.dispenseCalled {
		t.Fatal("no stock movement may happen for a cancelled prescription")
	}
}

func TestDispenseAllowsPartiallyDispensed(t *testing.T) {
	item := models.PrescriptionItem{BaseModel: models.BaseModel{ID: uuid.New()}, Quantity: 10, DispensedQty: 4}
	rx := &models.Prescription{
		BaseModel: models.BaseModel{ID: uuid.New()},
		Status:    models.PrescriptionPartiallyDispensed,
		Items:     []models.PrescriptionItem{item},
	}
	repo := &fakeRepo{prescription: rx}
	svc := newTestService(repo)

	_, _, err := svc.Dispense(rx.ID, DispenseRequest{
		Items: []DispenseItem{{PrescriptionItemID: item.ID.String(), Quantity: 6, MedicineID: uuid.NewString()}},
	}, uuid.New(), nil)

	if err != nil {
		t.Fatalf("partially dispensed prescriptions must remain dispensable, got %v", err)
	}
}

func TestDispenseIdempotentReplayDoesNotRedispense(t *testing.T) {
	item := models.PrescriptionItem{BaseModel: models.BaseModel{ID: uuid.New()}, Quantity: 10}
	// The first request already dispensed everything, so the prescription is now
	// DISPENSED. A retry with the same idempotency key must still succeed as a
	// duplicate instead of being rejected by the lifecycle guard.
	rx := &models.Prescription{
		BaseModel: models.BaseModel{ID: uuid.New()},
		Status:    models.PrescriptionDispensed,
		Items:     []models.PrescriptionItem{item},
	}
	repo := &fakeRepo{prescription: rx, dispenseDuplicate: true}
	svc := newTestService(repo)

	_, duplicate, err := svc.Dispense(rx.ID, DispenseRequest{
		IdempotencyKey: "key-1",
		Items:          []DispenseItem{{PrescriptionItemID: item.ID.String(), Quantity: 10, MedicineID: uuid.NewString()}},
	}, uuid.New(), nil)

	if err != nil {
		t.Fatalf("replay should succeed, got %v", err)
	}
	if !duplicate {
		t.Fatal("replay of the same idempotency key must be reported as duplicate")
	}
	if repo.dispenseOpts.IdempotencyKey != "key-1" {
		t.Fatalf("idempotency key should be forwarded, got %q", repo.dispenseOpts.IdempotencyKey)
	}
}

func TestCreatePurchaseConvertsStripsToTablets(t *testing.T) {
	medID := uuid.New()
	repo := &fakeRepo{medicine: &models.Medicine{
		BaseModel: models.BaseModel{ID: medID},
		Name:      "Paracetamol 500 mg",
		PackSize:  10, // 10 tablets per strip
	}}
	svc := newTestService(repo)

	// 10 strips @ ₹20/strip => must become 100 tablets, cost ₹2/tablet, ₹200 total.
	req := CreatePurchaseRequest{
		SupplierID:    uuid.NewString(),
		InvoiceNumber: "INV-1",
		InvoiceDate:   "2026-11-01",
		Items: []PurchaseItemRequest{{
			MedicineID:          medID.String(),
			BatchNumber:         "BATCH-A",
			PurchaseQty:         10,
			PurchaseRatePerUnit: 20,
		}},
	}
	inv, err := svc.CreatePurchase(req, uuid.New())
	if err != nil {
		t.Fatalf("create purchase should succeed, got %v", err)
	}
	if len(inv.Items) != 1 {
		t.Fatalf("expected 1 item, got %d", len(inv.Items))
	}
	it := inv.Items[0]
	if it.BaseUnits != 100 {
		t.Fatalf("expected 100 base units (tablets), got %v", it.BaseUnits)
	}
	if it.ReceivedBaseUnits != 100 {
		t.Fatalf("expected 100 received base units, got %v", it.ReceivedBaseUnits)
	}
	if it.UnitCost != 2 {
		t.Fatalf("expected unit cost ₹2/tablet, got %v", it.UnitCost)
	}
	if inv.TotalAmount != 200 {
		t.Fatalf("expected total ₹200, got %v", inv.TotalAmount)
	}
	if inv.Status != models.PurchaseDraft {
		t.Fatalf("draft purchases must be DRAFT, got %s", inv.Status)
	}
	// Draft must not touch stock.
	if repo.medicine.StockQty != 0 {
		t.Fatalf("draft must not change stock, got %v", repo.medicine.StockQty)
	}
}

func TestFinalizePurchaseIsIdempotentInDraftState(t *testing.T) {
	medID := uuid.New()
	repo := &fakeRepo{medicine: &models.Medicine{BaseModel: models.BaseModel{ID: medID}, PackSize: 10}}
	svc := newTestService(repo)
	inv, err := svc.CreatePurchase(CreatePurchaseRequest{
		SupplierID:    uuid.NewString(),
		InvoiceNumber: "INV-2",
		Items:         []PurchaseItemRequest{{MedicineID: medID.String(), BatchNumber: "B1", PurchaseQty: 5, PurchaseRatePerUnit: 10}},
	}, uuid.New())
	if err != nil {
		t.Fatalf("create failed: %v", err)
	}
	if _, err := svc.FinalizePurchase(inv.ID, uuid.New()); err != nil {
		t.Fatalf("first finalize should succeed, got %v", err)
	}
	if _, err := svc.FinalizePurchase(inv.ID, uuid.New()); !errors.Is(err, ErrPurchaseNotDraft) {
		t.Fatalf("re-finalize should be a no-op (ErrPurchaseNotDraft), got %v", err)
	}
}

func TestGetStockAlertsClassifiesStockAndExpiry(t *testing.T) {
	now := time.Now()
	exp := now.AddDate(0, 0, -5)
	soon := now.AddDate(0, 0, 30)
	medID := uuid.New()
	batchID := uuid.New()
	repo := &fakeRepo{
		medicine:          &models.Medicine{BaseModel: models.BaseModel{ID: medID}, Name: "Triphala", StockQty: 0, LowStockThreshold: 10},
		expiredBatches:    []models.MedicineBatch{{BaseModel: models.BaseModel{ID: uuid.New()}, MedicineID: medID, Medicine: models.Medicine{BaseModel: models.BaseModel{ID: medID}, Name: "Triphala"}, BatchNumber: "E1", ExpiryDate: &exp, RemainingQty: 5}},
		nearExpiryBatches: []models.MedicineBatch{{BaseModel: models.BaseModel{ID: batchID}, MedicineID: medID, Medicine: models.Medicine{BaseModel: models.BaseModel{ID: medID}, Name: "Triphala"}, BatchNumber: "N1", ExpiryDate: &soon, RemainingQty: 8}},
	}
	svc := newTestService(repo)

	alerts, err := svc.GetStockAlerts()
	if err != nil {
		t.Fatalf("alerts should succeed, got %v", err)
	}
	if len(alerts.OutOfStock) != 1 || !alerts.OutOfStock[0].OutOfStock {
		t.Fatalf("expected 1 out-of-stock alert, got %+v", alerts.OutOfStock)
	}
	if len(alerts.LowStock) != 0 {
		t.Fatalf("zero-stock should not also be low-stock, got %+v", alerts.LowStock)
	}
	if len(alerts.Expired) != 1 || !alerts.Expired[0].AlreadyExpired {
		t.Fatalf("expected 1 expired alert, got %+v", alerts.Expired)
	}
	if len(alerts.NearExpiry) != 1 || alerts.NearExpiry[0].AlreadyExpired {
		t.Fatalf("expected 1 near-expiry alert not flagged expired, got %+v", alerts.NearExpiry)
	}
}

func TestAdjustBatchNormalizesKindAndGuardsZero(t *testing.T) {
	batchID := uuid.New()
	updated := &models.MedicineBatch{BaseModel: models.BaseModel{ID: batchID}, RemainingQty: 2}
	repo := &fakeRepo{adjustBatch: updated}
	svc := newTestService(repo)

	// Zero quantity is rejected before touching the repository.
	if _, err := svc.AdjustBatch(batchID, BatchAdjustRequest{Quantity: 0, Reason: "recount"}, uuid.New()); err == nil {
		t.Fatal("zero quantity adjustment should be rejected")
	}

	// EXPIRED is booked as a WRITE_OFF in the ledger.
	if _, err := svc.AdjustBatch(batchID, BatchAdjustRequest{Quantity: -3, Reason: "expired stock", Kind: "EXPIRED"}, uuid.New()); err != nil {
		t.Fatalf("expired write-off should succeed, got %v", err)
	}
	if repo.lastAdjustKind != models.InventoryWriteOff {
		t.Fatalf("EXPIRED should normalize to WRITE_OFF, got %s", repo.lastAdjustKind)
	}
	if repo.lastAdjustQty != -3 || repo.lastAdjustReason != "expired stock" {
		t.Fatalf("qty/reason not passed through: qty=%v reason=%q", repo.lastAdjustQty, repo.lastAdjustReason)
	}

	// A blank kind defaults to ADJUSTMENT.
	if _, err := svc.AdjustBatch(batchID, BatchAdjustRequest{Quantity: 1, Reason: "recount found extra"}, uuid.New()); err != nil {
		t.Fatalf("recount should succeed, got %v", err)
	}
	if repo.lastAdjustKind != models.InventoryAdjustment {
		t.Fatalf("blank kind should default to ADJUSTMENT, got %s", repo.lastAdjustKind)
	}

	// Not-found bubbles up from the repository.
	repo2 := &fakeRepo{adjustBatch: nil}
	if _, err := newTestService(repo2).AdjustBatch(batchID, BatchAdjustRequest{Quantity: -1, Reason: "damage"}, uuid.New()); !errors.Is(err, ErrBatchNotFound) {
		t.Fatalf("missing batch should return ErrBatchNotFound, got %v", err)
	}
}

func TestReturnDispensingDelegatesAndPassesReason(t *testing.T) {
	id := uuid.New()
	repo := &fakeRepo{}
	svc := newTestService(repo)

	d, duplicate, err := svc.ReturnDispensing(id, ReturnDispensingRequest{Reason: "patient returned unopened strips"}, uuid.New())
	if err != nil {
		t.Fatalf("return should succeed, got %v", err)
	}
	if duplicate {
		t.Fatal("fresh return should not be a duplicate")
	}
	if repo.lastReturnReason != "patient returned unopened strips" {
		t.Fatalf("reason not passed through, got %q", repo.lastReturnReason)
	}
	if d.Status != models.DispensingReversed {
		t.Fatalf("returned dispensing should be REVERSED, got %s", d.Status)
	}

	// An already-reversed dispensing replays as a no-op duplicate.
	repo2 := &fakeRepo{returned: &models.Dispensing{BaseModel: models.BaseModel{ID: id}, Status: models.DispensingReversed}, returnDuplicate: true}
	_, dup2, err := newTestService(repo2).ReturnDispensing(id, ReturnDispensingRequest{Reason: "retry"}, uuid.New())
	if err != nil || !dup2 {
		t.Fatalf("replay should be a duplicate no-op, dup=%v err=%v", dup2, err)
	}

	// Not-found bubbles up.
	repo3 := &fakeRepo{returnErr: ErrDispensingNotFound}
	if _, _, err := newTestService(repo3).ReturnDispensing(id, ReturnDispensingRequest{Reason: "x"}, uuid.New()); !errors.Is(err, ErrDispensingNotFound) {
		t.Fatalf("missing dispensing should return ErrDispensingNotFound, got %v", err)
	}
}

func TestReturnPurchaseLineDelegatesAndSurfacesStatus(t *testing.T) {
	invID := uuid.New()
	itemID := uuid.New()
	req := PurchaseReturnRequest{ItemID: itemID, Quantity: 20, Reason: "damaged on arrival"}

	repo := &fakeRepo{purchase: &models.PurchaseInvoice{BaseModel: models.BaseModel{ID: invID}, Status: models.PurchaseFinalized}}
	inv, err := newTestService(repo).ReturnPurchaseLine(invID, req, uuid.New())
	if err != nil {
		t.Fatalf("return should succeed, got %v", err)
	}
	if inv.ID != invID {
		t.Fatalf("expected invoice %v, got %v", invID, inv.ID)
	}
	if repo.lastPurchaseRet.ItemID != itemID || repo.lastPurchaseRet.Quantity != 20 {
		t.Fatalf("request not passed through: %+v", repo.lastPurchaseRet)
	}

	// A draft invoice cannot be returned against.
	repo2 := &fakeRepo{purchaseReturnErr: ErrPurchaseNotFinalized}
	if _, err := newTestService(repo2).ReturnPurchaseLine(invID, req, uuid.New()); !errors.Is(err, ErrPurchaseNotFinalized) {
		t.Fatalf("draft return should surface ErrPurchaseNotFinalized, got %v", err)
	}
}
