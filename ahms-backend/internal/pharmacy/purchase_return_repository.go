package pharmacy

import (
	"errors"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Phase 5d purchase-return sentinels.
var (
	ErrPurchaseNotFinalized = errors.New("purchase invoice must be finalized before returning")
	ErrPurchaseItemNotFound = errors.New("purchase line not found on this invoice")
	ErrReturnExceedsStock   = errors.New("return quantity exceeds the stock still on hand for this batch")
)

// ReturnPurchaseLine sends part (or all) of one finalized purchase line back to
// the supplier in a single transaction: it reduces the batch's received and
// remaining quantities, drops the medicine cache with a reverse weighted-average
// cost, writes a PURCHASE_RETURN ledger entry, and credits the invoice (raising
// ReturnAmount and recomputing outstanding / payment status). The invoice's
// original TotalAmount is preserved so the purchase history stays intact.
func (r *repository) ReturnPurchaseLine(invoiceID uuid.UUID, req PurchaseReturnRequest, userID uuid.UUID) (*models.PurchaseInvoice, error) {
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var inv models.PurchaseInvoice
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&inv, "id = ?", invoiceID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrPurchaseNotFound
			}
			return err
		}
		if inv.Status != models.PurchaseFinalized {
			return ErrPurchaseNotFinalized
		}

		var item models.PurchaseInvoiceItem
		if err := tx.Where("id = ? AND purchase_invoice_id = ?", req.ItemID, inv.ID).First(&item).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrPurchaseItemNotFound
			}
			return err
		}

		var batch models.MedicineBatch
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&batch, "medicine_id = ? AND batch_number = ?", item.MedicineID, item.BatchNumber).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrBatchNotFound
			}
			return err
		}

		returned := roundMoney(req.Quantity)
		if returned <= fefoEpsilon {
			return errors.New("return quantity must be positive")
		}
		if returned > batch.RemainingQty+fefoEpsilon {
			return ErrReturnExceedsStock
		}

		newRemaining := roundMoney(batch.RemainingQty - returned)
		if newRemaining < 0 {
			newRemaining = 0
		}
		newReceived := roundMoney(batch.ReceivedQty - returned)
		if newReceived < 0 {
			newReceived = 0
		}
		if err := tx.Model(&models.MedicineBatch{}).Where("id = ?", batch.ID).
			Updates(map[string]interface{}{"remaining_qty": newRemaining, "received_qty": newReceived}).Error; err != nil {
			return err
		}

		var med models.Medicine
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&med, "id = ?", item.MedicineID).Error; err != nil {
			return err
		}
		newStock := roundMoney(med.StockQty - returned)
		if newStock < 0 {
			newStock = 0
		}
		newCost := med.PurchasePrice
		if newStock > 0 {
			remainingCost := med.StockQty*med.PurchasePrice - returned*item.UnitCost
			if remainingCost < 0 {
				remainingCost = 0
			}
			newCost = roundCost(remainingCost / newStock)
		} else {
			newCost = 0
		}
		if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).
			Updates(map[string]interface{}{"stock_qty": newStock, "purchase_price": newCost}).Error; err != nil {
			return err
		}

		bid := batch.ID
		if err := tx.Create(&models.InventoryTransaction{
			MedicineID:      med.ID,
			BatchID:         &bid,
			Type:            models.InventoryPurchaseRet,
			Quantity:        -returned,
			BalanceAfter:    newStock,
			BatchNumber:     batch.BatchNumber,
			ReferenceID:     inv.ID.String(),
			Notes:           "purchase return " + inv.InvoiceNumber + ": " + capReason(req.Reason),
			CreatedByUserID: userID,
		}).Error; err != nil {
			return err
		}

		inv.ReturnAmount = roundMoney(inv.ReturnAmount + roundMoney(returned*item.UnitCost))
		effectiveTotal := roundMoney(inv.TotalAmount - inv.ReturnAmount)
		if effectiveTotal < 0 {
			effectiveTotal = 0
		}
		outstanding := roundMoney(effectiveTotal - inv.AmountPaid)
		if outstanding < 0 {
			outstanding = 0
		}
		inv.Outstanding = outstanding
		inv.PaymentStatus = paymentStatusFor(inv.AmountPaid, effectiveTotal)
		return tx.Save(&inv).Error
	})
	if err != nil {
		return nil, err
	}
	return r.FindPurchaseWithItems(invoiceID)
}
