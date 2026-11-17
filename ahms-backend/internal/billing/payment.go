package billing

import (
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func itoa(n int) string { return strconv.Itoa(n) }

func pad(n int) string {
	s := strconv.Itoa(n)
	return strings.Repeat("0", 6-len(s)) + s
}

func truncate(s string, max int) string {
	r := []rune(s)
	if len(r) > max {
		return string(r[:max])
	}
	return s
}

// ErrRefundExceedsPaid is returned when a refund amount is larger than
// the amount already collected for the bill.
var ErrRefundExceedsPaid = errors.New("refund amount exceeds paid amount")

// ErrBillAlreadyPaid is returned when a payment is attempted against a
// bill that is already marked PAID.
var ErrBillAlreadyPaid = errors.New("bill is already fully paid")

// ErrOverpayment is returned when a payment exceeds the outstanding balance.
var ErrOverpayment = errors.New("amount exceeds outstanding balance")

// ErrIdempotentReplay is returned when this (bill, reference_number, amount)
// tuple was already recorded. Callers treat it as a no-op success.
var ErrIdempotentReplay = errors.New("idempotent replay: payment already recorded with this reference")

// ErrReferenceConflict is returned when a reference_number was previously used
// on the same bill but with a DIFFERENT amount — ambiguous and potentially a
// double-charge.
var ErrReferenceConflict = errors.New("payment reference already used on this bill for a different amount")

func cents(f float64) int64 { return int64(math.Round(f * 100)) }

func round2(f float64) float64 { return math.Round(f*100) / 100 }

func fromCents(c int64) float64 { return float64(c) / 100 }

func (r *repository) ApplyPayment(id uuid.UUID, amount float64, method, ref string, userID uuid.UUID) (*models.Bill, error) {
	if amount <= 0 {
		return nil, fmt.Errorf("amount must be greater than zero")
	}
	amount = round2(amount)
	ref = strings.TrimSpace(ref)

	err := r.db.Transaction(func(tx *gorm.DB) error {
		var bill models.Bill
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&bill, "id = ?", id).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		// Idempotency: identical (bill, reference, amount) is a replay and
		// must not double-charge. A reference reused for a different amount
		// is a hard conflict — the cashier needs to resolve it manually.
		if ref != "" {
			var existing models.Payment
			if q := tx.Where("bill_id = ? AND reference_number = ?", id, ref).First(&existing); q.Error == nil {
				if cents(existing.Amount) == cents(amount) {
					return ErrIdempotentReplay
				}
				return ErrReferenceConflict
			}
		}

		if bill.PaymentStatus == models.BillPaid || cents(bill.DueAmount) <= 0 {
			return ErrBillAlreadyPaid
		}
		if cents(amount) > cents(bill.DueAmount) {
			return fmt.Errorf("%w: %.2f > outstanding balance %.2f", ErrOverpayment, amount, bill.DueAmount)
		}

		paidCents := cents(bill.PaidAmount) + cents(amount)
		payableCents := cents(bill.NetAmount)

		status := models.BillUnpaid
		switch {
		case paidCents >= payableCents:
			paidCents = payableCents
			status = models.BillPaid
		case paidCents > 0:
			status = models.BillPartial
		}

		if err := tx.Model(&models.Bill{}).Where("id = ?", id).Updates(map[string]interface{}{
			"paid_amount":    fromCents(paidCents),
			"due_amount":     fromCents(payableCents - paidCents),
			"payment_status": status,
		}).Error; err != nil {
			return err
		}
		if err := tx.Create(&models.Payment{
			BillID:           bill.ID,
			Amount:           amount,
			Method:           method,
			ReferenceNumber:  ref,
			ReceivedByUserID: userID,
		}).Error; err != nil {
			return err
		}
		if bill.EncounterID != nil {
			if err := r.syncEncounterPayment(tx, *bill.EncounterID); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return r.FindBillByID(id, nil)
}

// ApplyRefund reverses a previously collected payment: it validates that
// the amount does not exceed what has been paid, records a negative
// Payment ledger entry (method REFUND), recomputes the bill totals and
// payment status, and re-syncs the linked encounter payment status.
func (r *repository) ApplyRefund(id uuid.UUID, amount float64, reason string, userID uuid.UUID) (*models.Bill, error) {
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var bill models.Bill
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&bill, "id = ?", id).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if amount <= 0 || cents(amount) > cents(bill.PaidAmount) {
			return ErrRefundExceedsPaid
		}
		paidCents := cents(bill.PaidAmount) - cents(amount)

		status := models.BillPartial

		switch {
		case paidCents <= 0:
			paidCents = 0
			status = models.BillUnpaid
		case paidCents >= cents(bill.NetAmount):
			status = models.BillPaid
		}

		if err := tx.Model(&models.Bill{}).Where("id = ?", id).Updates(map[string]interface{}{
			"paid_amount":    fromCents(paidCents),
			"due_amount":     fromCents(cents(bill.NetAmount) - paidCents),
			"payment_status": status,
		}).Error; err != nil {
			return err
		}
		if err := tx.Create(&models.Payment{
			BillID:           bill.ID,
			Amount:           -amount,
			Method:           models.PaymentMethodRefund,
			ReferenceNumber:  truncate(reason, 64),
			ReceivedByUserID: userID,
		}).Error; err != nil {
			return err
		}
		if bill.EncounterID != nil {
			if err := r.syncEncounterPayment(tx, *bill.EncounterID); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return r.FindBillByID(id, nil)
}
