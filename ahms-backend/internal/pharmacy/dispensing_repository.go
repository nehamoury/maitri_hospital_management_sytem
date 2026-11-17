package pharmacy

import (
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Phase 3 sentinels.
var (
	ErrOverDispense     = errors.New("dispensing more than the remaining prescribed quantity")
	ErrBatchNotEligible = errors.New("selected batch is not eligible for this medicine")
	ErrNoMedicineLink   = errors.New("prescription item is not linked to a medicine")
	ErrNoBatchesForMed  = errors.New("no eligible batches in stock for this medicine")

	// Lifecycle guards: medicines may only be issued against a prescription the
	// pharmacy has verified, and never against a cancelled one.
	ErrPrescriptionNotVerified = errors.New("prescription must be verified before dispensing")
	ErrPrescriptionCancelled   = errors.New("prescription is cancelled")
)

// dispenseLine is one parsed dispensing instruction.
type dispenseLine struct {
	PrescriptionItemID uuid.UUID
	MedicineID         uuid.UUID
	Qty                float64
	BatchID            *uuid.UUID // optional explicit batch; else FEFO
}

// dispenseOptions carries idempotency and billing/payment parameters.
type dispenseOptions struct {
	IdempotencyKey string
	PaymentMethod  string
	AmountPaid     *float64
	Discount       float64
	Notes          string
}

// CreateDispensing performs the whole dispensing transaction atomically:
// FEFO batch allocation, batch + cached-medicine deduction, DISPENSE ledger
// entries, the Dispensing/Item/Allocation records, prescription status update,
// and generation of the pharmacy Bill. Replays of the same idempotency key
// return the existing dispensing without touching stock (duplicate=true).
func (r *repository) CreateDispensing(rx *models.Prescription, lines []dispenseLine, opts dispenseOptions, userID uuid.UUID) (*models.Dispensing, bool, error) {
	var createdID uuid.UUID
	var duplicate bool

	err := r.db.Transaction(func(tx *gorm.DB) error {
		if opts.IdempotencyKey != "" {
			var existing models.Dispensing
			if err := tx.Where("idempotency_key = ?", opts.IdempotencyKey).First(&existing).Error; err == nil {
				createdID = existing.ID
				duplicate = true
				return nil
			} else if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}
		}

		// Lock the prescription so concurrent submits can't both read stale
		// dispensed quantities.
		var locked models.Prescription
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&locked, "id = ?", rx.ID).Error; err != nil {
			return err
		}

		// Re-check idempotency now that we hold the row lock. Two concurrent
		// submits with the same key both miss the pre-lock lookup; the loser
		// blocks here until the winner commits, then returns the existing
		// dispensing instead of failing the lifecycle guard below.
		if opts.IdempotencyKey != "" {
			var existing models.Dispensing
			if err := tx.Where("idempotency_key = ?", opts.IdempotencyKey).First(&existing).Error; err == nil {
				createdID = existing.ID
				duplicate = true
				return nil
			} else if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}
		}

		// Lifecycle guard. Re-read from the locked row rather than trusting the
		// snapshot in rx: a cancellation may have committed since the service
		// loaded it.
		switch {
		case locked.Status == models.PrescriptionCancelled:
			return ErrPrescriptionCancelled
		case !models.PrescriptionIsDispensable(locked.Status):
			return ErrPrescriptionNotVerified
		}

		var enc models.Encounter
		if err := tx.First(&enc, "id = ?", rx.EncounterID).Error; err != nil {
			return err
		}

		now := time.Now()
		disp := models.Dispensing{
			PrescriptionID:  rx.ID,
			EncounterID:     rx.EncounterID,
			PatientID:       enc.PatientID,
			Status:          models.DispensingCompleted,
			IdempotencyKey:  opts.IdempotencyKey,
			DispensedAt:     now,
			Notes:           opts.Notes,
			CreatedByUserID: userID,
		}
		if err := tx.Create(&disp).Error; err != nil {
			return err
		}

		var subtotal, taxTotal float64
		var billItems []models.BillItem
		dispensedByItem := map[uuid.UUID]float64{}

		for _, ln := range lines {
			if ln.Qty <= fefoEpsilon {
				continue
			}

			var pi models.PrescriptionItem
			if err := tx.Where("id = ? AND prescription_id = ?", ln.PrescriptionItemID, rx.ID).First(&pi).Error; err != nil {
				return errors.New("prescription item not found")
			}
			remaining := float64(pi.Quantity) - float64(pi.DispensedQty)
			if ln.Qty-fefoEpsilon > remaining {
				return ErrOverDispense
			}
			if ln.MedicineID == uuid.Nil {
				return ErrNoMedicineLink
			}

			var med models.Medicine
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&med, "id = ?", ln.MedicineID).Error; err != nil {
				return errors.New("medicine not found")
			}

			// Resolve batch allocation (explicit batch or FEFO), decrementing
			// each batch under its row lock so overselling is impossible.
			allocs, err := r.allocateBatches(tx, med.ID, ln, now)
			if err != nil {
				return err
			}

			// Price each allocation at its batch's selling price (or the
			// medicine default), then build the dispensing item.
			var lineAmount float64
			priceByBatch := map[uuid.UUID]float64{}
			for _, al := range allocs {
				var b models.MedicineBatch
				if err := tx.First(&b, "id = ?", al.BatchID).Error; err != nil {
					return err
				}
				unit := med.SellingPrice
				if b.SellingPrice != nil {
					unit = *b.SellingPrice
				}
				priceByBatch[al.BatchID] = unit
				lineAmount += unit * al.Qty
			}
			lineAmount = roundMoney(lineAmount)
			lineTax := roundMoney(lineAmount * med.TaxRate / 100)
			subtotal += lineAmount
			taxTotal += lineTax

			item := models.DispensingItem{
				DispensingID:       disp.ID,
				PrescriptionItemID: pi.ID,
				MedicineID:         med.ID,
				DispensedQty:       ln.Qty,
				UnitPrice:          roundCost(safeDiv(lineAmount, ln.Qty)),
				TaxRate:            med.TaxRate,
				Amount:             lineAmount,
				TaxAmount:          lineTax,
			}
			if err := tx.Create(&item).Error; err != nil {
				return err
			}

			newMedTotal := roundMoney(med.StockQty - ln.Qty)
			if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).Update("stock_qty", newMedTotal).Error; err != nil {
				return err
			}

			for _, al := range allocs {
				if err := tx.Create(&models.DispensingBatchAllocation{
					DispensingItemID: item.ID,
					BatchID:          al.BatchID,
					BatchNumber:      al.BatchNumber,
					Qty:              al.Qty,
				}).Error; err != nil {
					return err
				}
				if err := tx.Create(&models.InventoryTransaction{
					MedicineID:      med.ID,
					BatchID:         &al.BatchID,
					Type:            models.InventoryDispense,
					Quantity:        -al.Qty,
					BalanceAfter:    newMedTotal,
					BatchNumber:     al.BatchNumber,
					ReferenceID:     disp.ID.String(),
					Notes:           "dispensed against prescription",
					CreatedByUserID: userID,
				}).Error; err != nil {
					return err
				}
			}

			dispensedByItem[pi.ID] = float64(pi.DispensedQty) + ln.Qty
			billItems = append(billItems, models.BillItem{
				Description: med.Name,
				Quantity:    int(ln.Qty),
				Rate:        roundCost(safeDiv(lineAmount, ln.Qty)),
				Amount:      lineAmount,
				ServiceType: models.BillServicePharmacy,
			})
		}

		// Persist the running dispensed quantities on the prescription items.
		for itemID, newDispensed := range dispensedByItem {
			if err := tx.Model(&models.PrescriptionItem{}).Where("id = ?", itemID).
				Update("dispensed_qty", int(newDispensed)).Error; err != nil {
				return err
			}
		}

		// Recompute prescription status from stored quantities.
		if err := r.recomputePrescriptionStatus(tx, rx.ID, userID, "Medicines dispensed"); err != nil {
			return err
		}

		// Build the pharmacy bill.
		subtotal = roundMoney(subtotal)
		taxTotal = roundMoney(taxTotal)
		discount := roundMoney(opts.Discount)
		net := roundMoney(subtotal + taxTotal - discount)
		if net < 0 {
			net = 0
		}
		paid := net
		if opts.AmountPaid != nil {
			paid = roundMoney(*opts.AmountPaid)
			if paid > net {
				paid = net
			}
			if paid < 0 {
				paid = 0
			}
		}
		method := opts.PaymentMethod
		if method == "" {
			method = "CASH"
		}

		billNo, err := nextPharmacyBillNumber(tx, now.Year())
		if err != nil {
			return err
		}
		bill := models.Bill{
			BillNo:         billNo,
			BillType:       models.BillTypePharmacy,
			PatientID:      enc.PatientID,
			EncounterID:    &rx.EncounterID,
			TotalAmount:    subtotal,
			Discount:       discount,
			TaxAmount:      taxTotal,
			NetAmount:      net,
			PaidAmount:     paid,
			DueAmount:      roundMoney(net - paid),
			PaymentStatus:  paymentStatusFor(paid, net),
			BilledByUserID: userID,
		}
		if err := tx.Create(&bill).Error; err != nil {
			return err
		}
		for i := range billItems {
			billItems[i].BillID = bill.ID
			if err := tx.Create(&billItems[i]).Error; err != nil {
				return err
			}
		}
		if paid > 0 {
			if err := tx.Create(&models.Payment{
				BillID:           bill.ID,
				Amount:           paid,
				Method:           method,
				ReceivedByUserID: userID,
			}).Error; err != nil {
				return err
			}
		}

		if err := tx.Model(&models.Dispensing{}).Where("id = ?", disp.ID).Update("bill_id", bill.ID).Error; err != nil {
			return err
		}
		createdID = disp.ID
		return nil
	})
	if err != nil {
		return nil, false, err
	}
	full, err := r.loadDispensing(createdID)
	return full, duplicate, err
}

// allocateBatches resolves and decrements the batches covering a line's
// quantity, locking rows so two concurrent dispenses cannot oversell.
func (r *repository) allocateBatches(tx *gorm.DB, medicineID uuid.UUID, ln dispenseLine, now time.Time) ([]fefoAllocation, error) {
	if ln.BatchID != nil {
		var b models.MedicineBatch
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&b, "id = ?", *ln.BatchID).Error; err != nil {
			return nil, err
		}
		if b.MedicineID != medicineID {
			return nil, ErrBatchNotEligible
		}
		if !b.IsDispensable(now) || b.RemainingQty+fefoEpsilon < ln.Qty {
			return nil, ErrInsufficientStock
		}
		if err := tx.Model(&models.MedicineBatch{}).Where("id = ?", b.ID).
			Update("remaining_qty", roundMoney(b.RemainingQty-ln.Qty)).Error; err != nil {
			return nil, err
		}
		return []fefoAllocation{{BatchID: b.ID, BatchNumber: b.BatchNumber, Qty: ln.Qty}}, nil
	}

	var bs []models.MedicineBatch
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("medicine_id = ? AND status = ?", medicineID, models.BatchActive).
		Where("remaining_qty > ?", fefoEpsilon).
		Where("expiry_date IS NULL OR expiry_date > ?", now).
		Order("expiry_date ASC NULLS LAST, created_at ASC").
		Find(&bs).Error; err != nil {
		return nil, err
	}
	if len(bs) == 0 {
		return nil, ErrNoBatchesForMed
	}

	cands := make([]fefoCandidate, 0, len(bs))
	byID := map[uuid.UUID]models.MedicineBatch{}
	for _, b := range bs {
		cands = append(cands, fefoCandidate{BatchID: b.ID, BatchNumber: b.BatchNumber, Expiry: b.ExpiryDate, Remaining: b.RemainingQty})
		byID[b.ID] = b
	}
	allocs, ok := allocateFEFO(cands, ln.Qty)
	if !ok {
		return nil, ErrInsufficientStock
	}
	for _, al := range allocs {
		b := byID[al.BatchID]
		if err := tx.Model(&models.MedicineBatch{}).Where("id = ?", b.ID).
			Update("remaining_qty", roundMoney(b.RemainingQty-al.Qty)).Error; err != nil {
			return nil, err
		}
	}
	return allocs, nil
}

// recomputePrescriptionStatus derives the prescription status from the stored
// dispensed quantities and appends an audit row when the status actually
// changes. CANCELLED is terminal — issuing or returning medicines must never
// resurrect a cancelled prescription.
func (r *repository) recomputePrescriptionStatus(tx *gorm.DB, rxID uuid.UUID, userID uuid.UUID, reason string) error {
	var rx models.Prescription
	if err := tx.Select("id", "status").First(&rx, "id = ?", rxID).Error; err != nil {
		return err
	}
	if rx.Status == models.PrescriptionCancelled {
		return nil
	}

	var items []models.PrescriptionItem
	if err := tx.Where("prescription_id = ?", rxID).Find(&items).Error; err != nil {
		return err
	}
	fully := 0
	totalDispensed := 0
	for _, it := range items {
		totalDispensed += it.DispensedQty
		if float64(it.DispensedQty) >= float64(it.Quantity)-fefoEpsilon {
			fully++
		}
	}
	status := models.PrescriptionPartiallyDispensed
	if len(items) > 0 && fully >= len(items) {
		status = models.PrescriptionDispensed
	}
	// Nothing outstanding — e.g. every dispensing has been returned — so the
	// prescription drops back to VERIFIED (not PRESCRIBED) and can be dispensed
	// again without re-verification.
	if totalDispensed == 0 {
		if rx.Status == models.PrescriptionPrescribed || rx.Status == models.PrescriptionVerified {
			return nil
		}
		status = models.PrescriptionVerified
	}
	if status == rx.Status {
		return nil
	}
	if err := tx.Model(&models.Prescription{}).Where("id = ?", rxID).Update("status", status).Error; err != nil {
		return err
	}
	return tx.Create(&models.PrescriptionStatusHistory{
		PrescriptionID:  rxID,
		FromStatus:      rx.Status,
		ToStatus:        status,
		Reason:          reason,
		ChangedByUserID: userID,
	}).Error
}

func (r *repository) loadDispensing(id uuid.UUID) (*models.Dispensing, error) {
	var disp models.Dispensing
	err := r.db.Preload("Prescription").Preload("Items.Allocations").Preload("Items.Medicine").
		Preload("Bill.Items").Preload("Bill.Patient").Preload("Bill.Payments").
		First(&disp, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &disp, nil
}

func safeDiv(a, b float64) float64 {
	if b == 0 {
		return 0
	}
	return a / b
}

// nextBillNumber increments the shared yearly BILL counter inside the given
// transaction. Used for IPD medication charges, which are billed to the
// admission and belong to the hospital invoice series.
func nextBillNumber(tx *gorm.DB, year int) (string, error) {
	var counter models.BillCounter
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		FirstOrCreate(&counter, models.BillCounter{Year: year}).Error; err != nil {
		return "", err
	}
	counter.LastNumber++
	if err := tx.Save(&counter).Error; err != nil {
		return "", err
	}
	return "BILL-" + strconv.Itoa(year) + "-" + padBill(counter.LastNumber), nil
}

// nextPharmacyBillNumber increments the pharmacy-only yearly counter inside the
// given transaction so the medicine invoice number is generated atomically with
// the dispensing itself. Pharmacy sales use their own series
// (PHARM-YYYY-NNNNNN) so they never mix with hospital bills.
func nextPharmacyBillNumber(tx *gorm.DB, year int) (string, error) {
	var counter models.PharmacyBillCounter
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		FirstOrCreate(&counter, models.PharmacyBillCounter{Year: year}).Error; err != nil {
		return "", err
	}
	counter.LastNumber++
	if err := tx.Save(&counter).Error; err != nil {
		return "", err
	}
	return "PHARM-" + strconv.Itoa(year) + "-" + padBill(counter.LastNumber), nil
}

func padBill(n int) string {
	s := strconv.Itoa(n)
	return strings.Repeat("0", 6-len(s)) + s
}
