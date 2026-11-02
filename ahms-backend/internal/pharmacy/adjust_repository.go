package pharmacy

import (
	"errors"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ErrBatchNotFound is returned when a batch id matches no row.
var ErrBatchNotFound = errors.New("batch not found")

// AdjustBatch applies a signed correction to a single batch's remaining
// quantity (write-off, damage, expiry disposal or an approved recount) and
// records it in both the batch-level ledger and the medicine cache. Quantity is
// in base units; positive adds, negative removes, and the result is clamped so
// a batch can never go below zero.
func (r *repository) AdjustBatch(batchID uuid.UUID, qty float64, reason string, kind string, userID uuid.UUID) (*models.MedicineBatch, error) {
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var batch models.MedicineBatch
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&batch, "id = ?", batchID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrBatchNotFound
			}
			return err
		}

		newRemaining := roundMoney(batch.RemainingQty + qty)
		if newRemaining < 0 {
			newRemaining = 0
		}
		applied := roundMoney(newRemaining - batch.RemainingQty) // signed, post-clamp delta
		if applied == 0 {
			return errors.New("adjustment has no effect on this batch")
		}

		if err := tx.Model(&models.MedicineBatch{}).Where("id = ?", batchID).
			Update("remaining_qty", newRemaining).Error; err != nil {
			return err
		}

		var med models.Medicine
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&med, "id = ?", batch.MedicineID).Error; err != nil {
			return err
		}
		newMedTotal := roundMoney(med.StockQty + applied)
		if newMedTotal < 0 {
			newMedTotal = 0
		}
		if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).
			Update("stock_qty", newMedTotal).Error; err != nil {
			return err
		}

		txType := kind
		if txType == "" {
			txType = models.InventoryAdjustment
		}
		return tx.Create(&models.InventoryTransaction{
			MedicineID:      med.ID,
			BatchID:         &batch.ID,
			Type:            txType,
			Quantity:        applied,
			BalanceAfter:    newMedTotal,
			BatchNumber:     batch.BatchNumber,
			ReferenceID:     batch.ID.String(),
			Notes:           reason,
			CreatedByUserID: userID,
		}).Error
	})
	if err != nil {
		return nil, err
	}
	var updated models.MedicineBatch
	if err := r.db.Preload("Medicine").First(&updated, "id = ?", batchID).Error; err != nil {
		return nil, err
	}
	return &updated, nil
}
