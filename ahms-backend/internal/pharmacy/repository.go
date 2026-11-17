package pharmacy

import (
	"errors"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ErrNotFound is returned when an id doesn't match any row.
var ErrNotFound = errors.New("record not found")

// ErrInvalidInput is returned when a payload value cannot be interpreted.
var ErrInvalidInput = errors.New("invalid input")

// ErrInsufficientStock is returned when dispensing more than available.
var ErrInsufficientStock = errors.New("insufficient stock")

// Repository is the data-access layer for pharmacy.
type Repository interface {
	CreateMedicine(m *models.Medicine) error
	FindAllMedicines(search string, lowStock bool, outOfStock bool, nearExpiry bool, expired bool) ([]models.Medicine, error)
	FindMedicineByID(id uuid.UUID) (*models.Medicine, error)
	UpdateMedicine(m *models.Medicine) error
	AdjustStock(m *models.Medicine, qty float64, batchNumber string, notes string, userID uuid.UUID) error
	ReturnStock(m *models.Medicine, qty float64, batchNumber string, notes string, userID uuid.UUID) error
	ListTransactions(medicineID uuid.UUID) ([]models.InventoryTransaction, error)
	FindPrescriptionWithItems(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error)
	CreateDispensing(rx *models.Prescription, lines []dispenseLine, opts dispenseOptions, userID uuid.UUID) (*models.Dispensing, bool, error)
	FindDoctorOrStaffRoleName(userID uuid.UUID) (string, error)

	// Suppliers, batch-wise inventory and purchasing (Phase 2).
	CreateSupplier(s *models.Supplier) error
	ListSuppliers(search string) ([]models.Supplier, error)
	FindSupplierByID(id uuid.UUID) (*models.Supplier, error)
	UpdateSupplier(s *models.Supplier) error

	ListMedicineBatches(medicineID uuid.UUID) ([]models.MedicineBatch, error)
	FindMedicineByUniqueName(name string) (*models.Medicine, error)
	ReceiveStock(medicineID uuid.UUID, qty float64, batchNumber string, expiry *time.Time, unitCost float64, reference string, userID uuid.UUID) error
	// ReceiveIntoBatch books a physical stock receipt into a batch and
	// recomputes the cached medicine balance from the batch ledger.
	ReceiveIntoBatch(medicineID uuid.UUID, req ReceiveStockRequest, userID uuid.UUID) (*models.MedicineBatch, error)

	CreatePurchase(inv *models.PurchaseInvoice, items []models.PurchaseInvoiceItem) error
	UpdatePurchase(id uuid.UUID, inv *models.PurchaseInvoice, items []models.PurchaseInvoiceItem) error
	FindPurchaseWithItems(id uuid.UUID) (*models.PurchaseInvoice, error)
	ListPurchases(status, supplierID string) ([]models.PurchaseInvoice, error)
	FinalizePurchase(id uuid.UUID, userID uuid.UUID) (*models.PurchaseInvoice, error)

	// Alerts (Phase 5).
	FindLowStockMedicines() ([]models.Medicine, error)
	FindExpiringBatches(now time.Time) (expired []models.MedicineBatch, nearExpiry []models.MedicineBatch, err error)

	// Batch-level write-off / adjustment (Phase 5).
	AdjustBatch(batchID uuid.UUID, qty float64, reason, kind string, userID uuid.UUID) (*models.MedicineBatch, error)

	// Patient returns (Phase 5).
	ReturnDispensing(dispensingID uuid.UUID, reason string, userID uuid.UUID) (*models.Dispensing, bool, error)

	// Purchase returns to supplier (Phase 5).
	ReturnPurchaseLine(invoiceID uuid.UUID, req PurchaseReturnRequest, userID uuid.UUID) (*models.PurchaseInvoice, error)

	// IPD medication issues (doctor order -> pharmacy issue -> IPD bill).
	ListIPDOrders(status, admissionID, search string) ([]IPDOrderView, error)
	FindIPDOrderByID(id uuid.UUID) (*models.IPDMedicationOrder, error)
	CreateIPDIssue(orderID uuid.UUID, qty float64, batchID *uuid.UUID, idempotencyKey, notes string, userID uuid.UUID) (*models.IPDMedicationIssue, bool, error)
	FindIPDIssueByID(id uuid.UUID) (*models.IPDMedicationIssue, error)
	ListIPDIssues(f IPDIssueFilter) ([]models.IPDMedicationIssue, error)
	FindIPDIssueItemByID(id uuid.UUID) (*models.IPDMedicationIssueItem, error)
	SumIPDReturnedQty(itemID uuid.UUID) (float64, error)
	ReturnIPDIssue(issueID, itemID uuid.UUID, qty float64, reason string, restockable bool, idempotencyKey string, userID uuid.UUID) (*models.IPDMedicationReturn, bool, error)

	// Dashboard (KPIs, dispensing queue and recent activity).
	Dashboard(scope *models.DataScope) (*PharmacyDashboard, error)

	// Patient-scoped dispensing / return history for the patient detail view.
	PatientDispensingHistory(patientID uuid.UUID, scope *models.DataScope) (*PatientDispensingHistoryResponse, error)
}

type repository struct {
	db *gorm.DB
}

// NewRepository builds a Repository backed by GORM/PostgreSQL.
func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

// applyDoctorScope restricts prescription queries to prescriptions written by
// the given doctor. A nil scope or a scope without a DoctorID leaves the
// query unscoped (pharmacy staff get full access).
func applyDoctorScope(q *gorm.DB, scope *models.DataScope) *gorm.DB {
	if scope == nil || scope.DoctorID == nil {
		return q
	}
	return q.Where("prescriptions.doctor_id = ?", *scope.DoctorID)
}

func (r *repository) CreateMedicine(m *models.Medicine) error {
	return r.db.Create(m).Error
}

func (r *repository) FindAllMedicines(search string, lowStock bool, outOfStock bool, nearExpiry bool, expired bool) ([]models.Medicine, error) {
	query := r.db.Order("name asc")
	if search != "" {
		like := "%" + search + "%"
		query = query.Where("name ILIKE ? OR formulation ILIKE ?", like, like)
	}
	if lowStock {
		query = query.Where("stock_qty <= low_stock_threshold")
	}
	if outOfStock {
		query = query.Where("stock_qty <= 0.001")
	}
	now := time.Now()
	nearExpiryCutoff := now.AddDate(0, 3, 0)
	if nearExpiry {
		query = query.Where("expiry_date IS NOT NULL AND expiry_date > ? AND expiry_date <= ?", now, nearExpiryCutoff)
	}
	if expired {
		query = query.Where("expiry_date IS NOT NULL AND expiry_date <= ?", now)
	}
	var list []models.Medicine
	err := query.Find(&list).Error
	return list, err
}

func (r *repository) FindMedicineByID(id uuid.UUID) (*models.Medicine, error) {
	var m models.Medicine
	err := r.db.First(&m, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &m, err
}

func (r *repository) UpdateMedicine(m *models.Medicine) error {
	return r.db.Save(m).Error
}

// AdjustStock applies a signed quantity change and records an inventory
// transaction atomically. The medicine row is locked so concurrent
// adjustments cannot corrupt the balance.
func (r *repository) AdjustStock(m *models.Medicine, qty float64, batchNumber string, notes string, userID uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var locked models.Medicine
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&locked, "id = ?", m.ID).Error; err != nil {
			return err
		}
		newBalance := locked.StockQty + qty
		if newBalance < 0 {
			return ErrInsufficientStock
		}
		if err := tx.Model(&models.Medicine{}).Where("id = ?", m.ID).Update("stock_qty", newBalance).Error; err != nil {
			return err
		}
		return tx.Create(&models.InventoryTransaction{
			MedicineID:      m.ID,
			Type:            txTypeFor(qty),
			Quantity:        qty,
			BalanceAfter:    newBalance,
			BatchNumber:     batchNumber,
			Notes:           notes,
			CreatedByUserID: userID,
		}).Error
	})
}

func txTypeFor(qty float64) string {
	if qty > 0 {
		return models.InventoryPurchase
	}
	if qty < 0 {
		return models.InventoryAdjustment
	}
	return models.InventoryAdjustment
}

// ReturnStock adds returned stock back to the medicine balance and records a
// RETURN inventory transaction atomically.
func (r *repository) ReturnStock(m *models.Medicine, qty float64, batchNumber string, notes string, userID uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var locked models.Medicine
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&locked, "id = ?", m.ID).Error; err != nil {
			return err
		}
		newBalance := locked.StockQty + qty
		if err := tx.Model(&models.Medicine{}).Where("id = ?", m.ID).Update("stock_qty", newBalance).Error; err != nil {
			return err
		}
		return tx.Create(&models.InventoryTransaction{
			MedicineID:      m.ID,
			Type:            models.InventoryReturn,
			Quantity:        qty,
			BalanceAfter:    newBalance,
			BatchNumber:     batchNumber,
			Notes:           notes,
			CreatedByUserID: userID,
		}).Error
	})
}

// ListTransactions returns the stock-movement history for one medicine.
func (r *repository) ListTransactions(medicineID uuid.UUID) ([]models.InventoryTransaction, error) {
	var list []models.InventoryTransaction
	err := r.db.Preload("Medicine").
		Where("medicine_id = ?", medicineID).
		Order("created_at desc").
		Limit(200).
		Find(&list).Error
	return list, err
}

func (r *repository) FindPrescriptionWithItems(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	var p models.Prescription
	query := r.db.Preload("Doctor.User").Preload("Items").Preload("VerifiedBy").Preload("CancelledBy").
		Where("prescriptions.id = ?", id)
	query = applyDoctorScope(query, scope)
	err := query.First(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &p, err
}

// DispenseItems was superseded by CreateDispensing (see dispensing_repository.go),
// which adds FEFO batch allocation, automatic pharmacy billing and idempotency.

func (r *repository) FindDoctorOrStaffRoleName(userID uuid.UUID) (string, error) {
	var user models.User
	if err := r.db.First(&user, "id = ?", userID).Error; err != nil {
		return "", err
	}
	return user.FullName, nil
}
