package pharmacy

import (
	"errors"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ReceiveIntoBatch books a physical stock receipt (new purchase, donated stock,
// opening balance, ...) into a batch. The batch ledger is the source of truth,
// so a batch row is created when the batch number is not on file, and the
// cached medicines.stock_qty is recomputed from the eligible (ACTIVE,
// non-expired) batch balances inside the same transaction.
func (r *repository) ReceiveIntoBatch(medicineID uuid.UUID, req ReceiveStockRequest, userID uuid.UUID) (*models.MedicineBatch, error) {
	if req.Quantity <= 0 {
		return nil, errors.New("quantity must be greater than zero")
	}
	batchNumber := strings.TrimSpace(req.BatchNumber)
	if batchNumber == "" {
		return nil, errors.New("batch number is required")
	}

	var expiry *time.Time
	if req.ExpiryDate != "" {
		t, err := time.Parse("2006-01-02", req.ExpiryDate)
		if err != nil {
			return nil, errors.New("expiry date must be YYYY-MM-DD")
		}
		expiry = &t
	}

	var supplierID *uuid.UUID
	if strings.TrimSpace(req.SupplierID) != "" {
		id, err := uuid.Parse(req.SupplierID)
		if err != nil {
			return nil, errors.New("invalid supplier id")
		}
		var supplier models.Supplier
		if err := r.db.First(&supplier, "id = ?", id).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, ErrSupplierNotFound
			}
			return nil, err
		}
		supplierID = &id
	}

	var out models.MedicineBatch
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var med models.Medicine
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&med, "id = ?", medicineID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}

		newTotal := roundMoney(med.StockQty + req.Quantity)
		purchasePrice := med.PurchasePrice
		if req.PurchasePrice > 0 && newTotal > 0 {
			purchasePrice = roundCost((med.StockQty*med.PurchasePrice + req.Quantity*req.PurchasePrice) / newTotal)
		}

		updates := map[string]interface{}{"purchase_price": purchasePrice}
		if req.SellingPrice != nil {
			updates["selling_price"] = *req.SellingPrice
		}
		if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).Updates(updates).Error; err != nil {
			return err
		}

		var batch models.MedicineBatch
		found := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&batch, "medicine_id = ? AND batch_number = ?", med.ID, batchNumber).Error == nil
		if found {
			batch.ReceivedQty = roundMoney(batch.ReceivedQty + req.Quantity)
			batch.RemainingQty = roundMoney(batch.RemainingQty + req.Quantity)
			if expiry != nil {
				batch.ExpiryDate = expiry
			}
			if req.PurchasePrice > 0 {
				batch.PurchasePrice = roundCost(req.PurchasePrice)
			}
			if req.SellingPrice != nil {
				batch.SellingPrice = req.SellingPrice
			}
			if supplierID != nil {
				batch.SupplierID = supplierID
			}
			if note := strings.TrimSpace(req.Notes); note != "" {
				if strings.TrimSpace(batch.Notes) == "" {
					batch.Notes = note
				} else {
					batch.Notes += "\n" + note
				}
			}
			if err := tx.Save(&batch).Error; err != nil {
				return err
			}
		} else {
			batch = models.MedicineBatch{
				MedicineID:    med.ID,
				BatchNumber:   batchNumber,
				ExpiryDate:    expiry,
				PurchasePrice: roundCost(req.PurchasePrice),
				SellingPrice:  req.SellingPrice,
				ReceivedQty:   req.Quantity,
				RemainingQty:  req.Quantity,
				Status:        models.BatchActive,
				SupplierID:    supplierID,
				Notes:         strings.TrimSpace(req.Notes),
			}
			if err := tx.Create(&batch).Error; err != nil {
				return err
			}
		}

		// Recompute the cached balance from eligible batches so the batch ledger
		// and medicines.stock_qty can never drift apart.
		var eligible float64
		if err := tx.Model(&models.MedicineBatch{}).
			Where("medicine_id = ? AND status = ?", med.ID, models.BatchActive).
			Where("expiry_date IS NULL OR expiry_date > ?", time.Now()).
			Select("COALESCE(SUM(remaining_qty), 0)").
			Scan(&eligible).Error; err != nil {
			return err
		}
		eligible = roundMoney(eligible)
		if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).
			Update("stock_qty", eligible).Error; err != nil {
			return err
		}

		reference := strings.TrimSpace(req.Reference)
		if reference == "" {
			reference = batch.ID.String()
		}
		notes := strings.TrimSpace(req.Notes)
		if notes == "" {
			notes = "manual stock receipt"
		}
		if err := tx.Create(&models.InventoryTransaction{
			MedicineID:      med.ID,
			BatchID:         &batch.ID,
			Type:            models.InventoryPurchase,
			Quantity:        req.Quantity,
			BalanceAfter:    eligible,
			BatchNumber:     batchNumber,
			ReferenceID:     reference,
			Notes:           notes,
			CreatedByUserID: userID,
		}).Error; err != nil {
			return err
		}

		batch.Medicine = med
		out = batch
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &out, nil
}
