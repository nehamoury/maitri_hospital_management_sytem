package pharmacy

import (
	"errors"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Phase 5c return sentinels.
var (
	ErrDispensingNotFound      = errors.New("dispensing not found")
	ErrDispensingNotReversible = errors.New("dispensing is not in a reversible state")
)

// ReturnDispensing reverses a completed dispensing in a single transaction:
// every batch allocation is put back, the medicine cache and the prescription
// item quantities are restored, a RETURN ledger entry is written per batch,
// the generated pharmacy bill is refunded/voided, and the dispensing is marked
// REVERSED. Replays against an already-reversed dispensing are a no-op and
// return duplicate=true so a retried submit never double-restocks.
func (r *repository) ReturnDispensing(dispensingID uuid.UUID, reason string, userID uuid.UUID) (*models.Dispensing, bool, error) {
	var duplicate bool

	err := r.db.Transaction(func(tx *gorm.DB) error {
		var disp models.Dispensing
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&disp, "id = ?", dispensingID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrDispensingNotFound
			}
			return err
		}
		if disp.Status == models.DispensingReversed {
			duplicate = true
			return nil
		}
		if disp.Status != models.DispensingCompleted {
			return ErrDispensingNotReversible
		}

		var items []models.DispensingItem
		if err := tx.Where("dispensing_id = ?", disp.ID).Find(&items).Error; err != nil {
			return err
		}

		// Restock each allocation's batch and group the returned quantities by
		// medicine so the cache update and ledger balances stay consistent.
		type returned struct {
			batchID     uuid.UUID
			batchNumber string
			qty         float64
		}
		byMedicine := map[uuid.UUID][]returned{}
		for _, it := range items {
			var allocs []models.DispensingBatchAllocation
			if err := tx.Where("dispensing_item_id = ?", it.ID).Find(&allocs).Error; err != nil {
				return err
			}
			for _, al := range allocs {
				var b models.MedicineBatch
				if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&b, "id = ?", al.BatchID).Error; err != nil {
					return err
				}
				newRemaining := roundMoney(b.RemainingQty + al.Qty)
				if err := tx.Model(&models.MedicineBatch{}).Where("id = ?", b.ID).
					Update("remaining_qty", newRemaining).Error; err != nil {
					return err
				}
				byMedicine[it.MedicineID] = append(byMedicine[it.MedicineID], returned{al.BatchID, al.BatchNumber, al.Qty})
			}
		}

		// Update the medicine cache and write one RETURN ledger row per batch,
		// carrying a running balance so the audit trail reads back correctly.
		for medID, rets := range byMedicine {
			var med models.Medicine
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&med, "id = ?", medID).Error; err != nil {
				return err
			}
			var total float64
			for _, rt := range rets {
				total += rt.qty
			}
			newTotal := roundMoney(med.StockQty + total)
			if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).
				Update("stock_qty", newTotal).Error; err != nil {
				return err
			}
			running := med.StockQty
			for _, rt := range rets {
				running = roundMoney(running + rt.qty)
				bid := rt.batchID
				if err := tx.Create(&models.InventoryTransaction{
					MedicineID:      med.ID,
					BatchID:         &bid,
					Type:            models.InventoryReturn,
					Quantity:        rt.qty,
					BalanceAfter:    running,
					BatchNumber:     rt.batchNumber,
					ReferenceID:     disp.ID.String(),
					Notes:           "returned to stock: " + capReason(reason),
					CreatedByUserID: userID,
				}).Error; err != nil {
					return err
				}
			}
		}

		// Roll the prescription item dispensed quantities back and recompute the
		// prescription status from the stored quantities.
		for _, it := range items {
			var pi models.PrescriptionItem
			if err := tx.Where("id = ?", it.PrescriptionItemID).First(&pi).Error; err != nil {
				return err
			}
			newDispensed := pi.DispensedQty - int(it.DispensedQty)
			if newDispensed < 0 {
				newDispensed = 0
			}
			if err := tx.Model(&models.PrescriptionItem{}).Where("id = ?", pi.ID).
				Update("dispensed_qty", newDispensed).Error; err != nil {
				return err
			}
		}
		if err := r.recomputePrescriptionStatus(tx, disp.PrescriptionID, userID, "Medicines returned: "+capReason(reason)); err != nil {
			return err
		}

		// Refund / void the generated pharmacy bill, preserving its line items.
		if disp.BillID != nil {
			var bill models.Bill
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&bill, "id = ?", *disp.BillID).Error; err != nil {
				return err
			}
			if bill.PaidAmount > 0 {
				if err := tx.Create(&models.Payment{
					BillID:           bill.ID,
					Amount:           -bill.PaidAmount,
					Method:           models.PaymentMethodRefund,
					ReferenceNumber:  capReason(reason),
					ReceivedByUserID: userID,
				}).Error; err != nil {
					return err
				}
			}
			if err := tx.Model(&models.Bill{}).Where("id = ?", bill.ID).Updates(map[string]interface{}{
				"paid_amount":    0,
				"due_amount":     0,
				"payment_status": models.BillRefunded,
			}).Error; err != nil {
				return err
			}
		}

		return tx.Model(&models.Dispensing{}).Where("id = ?", disp.ID).
			Update("status", models.DispensingReversed).Error
	})
	if err != nil {
		return nil, false, err
	}
	full, err := r.loadDispensing(dispensingID)
	return full, duplicate, err
}

func capReason(s string) string {
	r := []rune(s)
	if len(r) > 64 {
		return string(r[:64])
	}
	return s
}
