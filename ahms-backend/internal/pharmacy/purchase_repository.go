package pharmacy

import (
	"errors"
	"math"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Phase 2 sentinels.
var (
	ErrPurchaseNotFound = errors.New("purchase invoice not found")
	ErrPurchaseNotDraft = errors.New("purchase invoice is not in draft")
	ErrNoPurchaseItems  = errors.New("purchase invoice has no items")
	ErrSupplierNotFound = errors.New("supplier not found")
)

// roundMoney rounds to 2 decimals (currency) and roundCost to 4 decimals
// (per-unit cost). All financial math goes through these so line totals,
// header totals and the ledger stay consistent.
func roundMoney(x float64) float64 { return math.Round(x*100) / 100 }
func roundCost(x float64) float64  { return math.Round(x*10000) / 10000 }

// ---- Suppliers ----

func (r *repository) CreateSupplier(s *models.Supplier) error { return r.db.Create(s).Error }

func (r *repository) ListSuppliers(search string) ([]models.Supplier, error) {
	q := r.db.Order("name asc")
	if search != "" {
		like := "%" + search + "%"
		q = q.Where("name ILIKE ? OR contact_person ILIKE ? OR phone ILIKE ?", like, like, like)
	}
	var list []models.Supplier
	err := q.Find(&list).Error
	return list, err
}

func (r *repository) FindSupplierByID(id uuid.UUID) (*models.Supplier, error) {
	var s models.Supplier
	if err := r.db.First(&s, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrSupplierNotFound
		}
		return nil, err
	}
	return &s, nil
}

func (r *repository) UpdateSupplier(s *models.Supplier) error { return r.db.Save(s).Error }

// ---- Batch-wise inventory ----

func (r *repository) ListMedicineBatches(medicineID uuid.UUID) ([]models.MedicineBatch, error) {
	var list []models.MedicineBatch
	err := r.db.Where("medicine_id = ?", medicineID).
		Order("expiry_date ASC NULLS LAST, created_at ASC").
		Find(&list).Error
	return list, err
}

func (r *repository) FindMedicineByUniqueName(name string) (*models.Medicine, error) {
	var m models.Medicine
	if err := r.db.Where("name = ?", name).First(&m).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &m, nil
}

// ReceiveStock adds base units into a batch (creating it if needed), bumps the
// medicine's cached balance with a weighted-average cost, and records a PURCHASE
// movement atomically. Used for opening stock on medicine creation.
func (r *repository) ReceiveStock(medicineID uuid.UUID, qty float64, batchNumber string, expiry *time.Time, unitCost float64, reference string, userID uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var med models.Medicine
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&med, "id = ?", medicineID).Error; err != nil {
			return err
		}
		newTotal := med.StockQty + qty
		newPurchasePrice := med.PurchasePrice
		if newTotal > 0 && unitCost > 0 {
			newPurchasePrice = roundCost((med.StockQty*med.PurchasePrice + qty*unitCost) / newTotal)
		}
		if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).
			Updates(map[string]interface{}{"stock_qty": newTotal, "purchase_price": newPurchasePrice}).Error; err != nil {
			return err
		}

		var batch models.MedicineBatch
		exists := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&batch, "medicine_id = ? AND batch_number = ?", med.ID, batchNumber).Error == nil
		if exists {
			batch.ReceivedQty += qty
			batch.RemainingQty += qty
			if expiry != nil {
				batch.ExpiryDate = expiry
			}
			if err := tx.Save(&batch).Error; err != nil {
				return err
			}
		} else {
			batch = models.MedicineBatch{
				MedicineID:    med.ID,
				BatchNumber:   batchNumber,
				ExpiryDate:    expiry,
				PurchasePrice: roundCost(unitCost),
				ReceivedQty:   qty,
				RemainingQty:  qty,
				Status:        models.BatchActive,
			}
			if err := tx.Create(&batch).Error; err != nil {
				return err
			}
		}

		return tx.Create(&models.InventoryTransaction{
			MedicineID:      med.ID,
			BatchID:         &batch.ID,
			Type:            models.InventoryPurchase,
			Quantity:        qty,
			BalanceAfter:    newTotal,
			BatchNumber:     batchNumber,
			ReferenceID:     reference,
			Notes:           "opening stock",
			CreatedByUserID: userID,
		}).Error
	})
}

// ---- Purchasing ----

func (r *repository) CreatePurchase(inv *models.PurchaseInvoice, items []models.PurchaseInvoiceItem) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		inv.Status = models.PurchaseDraft
		if err := tx.Create(inv).Error; err != nil {
			return err
		}
		for i := range items {
			items[i].PurchaseInvoiceID = inv.ID
			if err := tx.Create(&items[i]).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

// UpdatePurchase replaces a DRAFT invoice's header fields and line items. It
// refuses to touch a finalized or cancelled invoice.
func (r *repository) UpdatePurchase(id uuid.UUID, inv *models.PurchaseInvoice, items []models.PurchaseInvoiceItem) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		var current models.PurchaseInvoice
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&current, "id = ?", id).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrPurchaseNotFound
			}
			return err
		}
		if current.Status != models.PurchaseDraft {
			return ErrPurchaseNotDraft
		}

		inv.ID = current.ID
		inv.Status = models.PurchaseDraft
		inv.CreatedByUserID = current.CreatedByUserID
		inv.CreatedAt = current.CreatedAt
		if err := tx.Save(inv).Error; err != nil {
			return err
		}
		// Hard-replace lines so stale items don't linger on a draft.
		if err := tx.Unscoped().Where("purchase_invoice_id = ?", id).Delete(&models.PurchaseInvoiceItem{}).Error; err != nil {
			return err
		}
		for i := range items {
			items[i].ID = uuid.Nil
			items[i].PurchaseInvoiceID = id
			if err := tx.Create(&items[i]).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *repository) FindPurchaseWithItems(id uuid.UUID) (*models.PurchaseInvoice, error) {
	var inv models.PurchaseInvoice
	err := r.db.Preload("Supplier").Preload("Items").Preload("Items.Medicine").
		Where("purchase_invoices.id = ?", id).First(&inv).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrPurchaseNotFound
	}
	if err != nil {
		return nil, err
	}
	return &inv, nil
}

func (r *repository) ListPurchases(status, supplierID string) ([]models.PurchaseInvoice, error) {
	q := r.db.Preload("Supplier").Preload("Items.Medicine").Order("invoice_date desc, created_at desc")
	if status != "" {
		q = q.Where("status = ?", status)
	}
	if supplierID != "" {
		q = q.Where("supplier_id = ?", supplierID)
	}
	var list []models.PurchaseInvoice
	err := q.Limit(300).Find(&list).Error
	return list, err
}

// FinalizePurchase atomically turns a DRAFT invoice into a FINALIZED one and,
// for the first time only, receives each line into batch-level stock, bumps the
// medicine's cached balance with a weighted-average cost, and writes a PURCHASE
// inventory transaction. Re-finalizing is a no-op (returns ErrPurchaseNotDraft)
// so stock is never added twice.
func (r *repository) FinalizePurchase(id uuid.UUID, userID uuid.UUID) (*models.PurchaseInvoice, error) {
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var inv models.PurchaseInvoice
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&inv, "id = ?", id).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrPurchaseNotFound
			}
			return err
		}
		if inv.Status != models.PurchaseDraft {
			return ErrPurchaseNotDraft
		}

		var items []models.PurchaseInvoiceItem
		if err := tx.Where("purchase_invoice_id = ?", id).Find(&items).Error; err != nil {
			return err
		}
		if len(items) == 0 {
			return ErrNoPurchaseItems
		}

		now := time.Now()
		for i := range items {
			item := &items[i]

			received := item.ReceivedBaseUnits
			if received <= 0 {
				received = item.BaseUnits
			}
			if received <= 0 {
				return ErrNoPurchaseItems
			}

			var med models.Medicine
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&med, "id = ?", item.MedicineID).Error; err != nil {
				return err
			}

			newTotal := med.StockQty + received
			newPurchasePrice := med.PurchasePrice
			if newTotal > 0 {
				newPurchasePrice = roundCost((med.StockQty*med.PurchasePrice + received*item.UnitCost) / newTotal)
			}
			if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).
				Updates(map[string]interface{}{"stock_qty": newTotal, "purchase_price": newPurchasePrice}).Error; err != nil {
				return err
			}

			// Upsert the batch, locking it when it already exists.
			var batch models.MedicineBatch
			batchExists := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
				First(&batch, "medicine_id = ? AND batch_number = ?", med.ID, item.BatchNumber).Error == nil
			if batchExists {
				batch.ReceivedQty += received
				batch.RemainingQty += received
				if item.ExpiryDate != nil {
					batch.ExpiryDate = item.ExpiryDate
				}
				batch.PurchasePrice = roundCost(item.UnitCost)
				if err := tx.Save(&batch).Error; err != nil {
					return err
				}
			} else {
				batch = models.MedicineBatch{
					MedicineID:            med.ID,
					BatchNumber:           item.BatchNumber,
					ExpiryDate:            item.ExpiryDate,
					PurchasePrice:         roundCost(item.UnitCost),
					ReceivedQty:           received,
					RemainingQty:          received,
					Status:                models.BatchActive,
					SupplierID:            &inv.SupplierID,
					PurchaseInvoiceID:     &inv.ID,
					PurchaseInvoiceItemID: &item.ID,
				}
				if err := tx.Create(&batch).Error; err != nil {
					return err
				}
			}

			if err := tx.Create(&models.InventoryTransaction{
				MedicineID:      med.ID,
				BatchID:         &batch.ID,
				Type:            models.InventoryPurchase,
				Quantity:        received,
				BalanceAfter:    newTotal,
				BatchNumber:     item.BatchNumber,
				ReferenceID:     inv.ID.String(),
				Notes:           "purchase receipt " + inv.InvoiceNumber,
				CreatedByUserID: userID,
			}).Error; err != nil {
				return err
			}
		}

		outstanding := roundMoney(inv.TotalAmount - inv.AmountPaid)
		if outstanding < 0 {
			outstanding = 0
		}
		inv.Outstanding = outstanding
		inv.PaymentStatus = paymentStatusFor(inv.AmountPaid, inv.TotalAmount)
		inv.Status = models.PurchaseFinalized
		inv.FinalizedAt = &now
		return tx.Save(&inv).Error
	})
	if err != nil {
		return nil, err
	}
	return r.FindPurchaseWithItems(id)
}

func paymentStatusFor(paid, total float64) string {
	switch {
	case total <= 0 || paid >= total:
		return models.BillPaid
	case paid > 0:
		return models.BillPartial
	default:
		return models.BillUnpaid
	}
}
