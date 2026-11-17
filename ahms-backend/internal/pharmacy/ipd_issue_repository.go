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

// ErrInvalidState is returned for an illegal issue/return transition.
var ErrInvalidState = errors.New("invalid state transition")

// ListIPDOrders returns verified medication orders visible to the pharmacy,
// optionally filtered by status, admission and a free-text search.
func (r *repository) ListIPDOrders(status, admissionID, search string) ([]IPDOrderView, error) {
	q := r.db.Model(&models.IPDMedicationOrder{}).
		Select(`ipd_medication_orders.id AS order_id,
			ipd_medication_orders.patient_id AS patient_id,
			patients.full_name AS patient_name,
			patients.uh_id AS uhid,
			admissions.id AS admission_id,
			admissions.admission_no AS admission_no,
			COALESCE(wards.name, '') AS ward_name,
			COALESCE(beds.bed_no, '') AS bed_no,
			users.full_name AS doctor_name,
			COALESCE(ipd_medication_orders.medicine_id::text, '') AS medicine_id,
			ipd_medication_orders.medicine_name_snapshot AS medicine_name,
			COALESCE(ipd_medication_orders.formulation, '') AS formulation,
			COALESCE(ipd_medication_orders.dosage, '') AS dosage,
			COALESCE(ipd_medication_orders.route, '') AS route,
			COALESCE(ipd_medication_orders.frequency, '') AS frequency,
			COALESCE(ipd_medication_orders.duration, '') AS duration,
			COALESCE(ipd_medication_orders.anupana, '') AS anupana,
			COALESCE(ipd_medication_orders.instructions, '') AS instructions,
			ipd_medication_orders.is_prn AS is_prn,
			ipd_medication_orders.quantity AS quantity,
			ipd_medication_orders.issued_qty AS issued_qty,
			(ipd_medication_orders.quantity - ipd_medication_orders.issued_qty) AS remaining_qty,
			ipd_medication_orders.status AS status,
			COALESCE(TO_CHAR(ipd_medication_orders.verified_at, 'YYYY-MM-DD HH24:MI:SS'), '') AS verified_at`).
		Joins("JOIN admissions ON admissions.id = ipd_medication_orders.admission_id").
		Joins("JOIN patients ON patients.id = ipd_medication_orders.patient_id").
		Joins("JOIN doctors ON doctors.id = ipd_medication_orders.doctor_id").
		Joins("JOIN users ON users.id = doctors.user_id").
		Joins("LEFT JOIN beds ON beds.id = admissions.bed_id").
		Joins("LEFT JOIN wards ON wards.id = beds.ward_id").
		Where("ipd_medication_orders.deleted_at IS NULL").
		Order("ipd_medication_orders.created_at desc").
		Limit(500)

	if admissionID != "" {
		q = q.Where("admissions.id = ?", admissionID)
	}
	if status != "" {
		q = q.Where("ipd_medication_orders.status = ?", status)
	} else {
		// Pharmacy only sees verified, issueable orders by default.
		q = q.Where("ipd_medication_orders.status IN ?", []string{models.MedOrderActive, models.MedOrderPartiallyIssued})
	}
	if search != "" {
		like := "%" + search + "%"
		q = q.Where(`patients.full_name ILIKE ? OR patients.uh_id ILIKE ?
			OR admissions.admission_no ILIKE ? OR ipd_medication_orders.medicine_name_snapshot ILIKE ?`,
			like, like, like, like)
	}
	var rows []IPDOrderView
	err := q.Scan(&rows).Error
	return rows, err
}

func (r *repository) FindIPDOrderByID(id uuid.UUID) (*models.IPDMedicationOrder, error) {
	var o models.IPDMedicationOrder
	err := r.db.
		Preload("Medicine").
		Preload("Patient").
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("VerifiedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		First(&o, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &o, err
}

// CreateIPDIssue performs the whole IPD issue transaction atomically: FEFO
// batch allocation, stock + ledger deduction, the issue records, the order's
// issued-quantity/status update, and generation of the IPD bill. Replays of the
// same idempotency key return the existing issue without touching stock.
func (r *repository) CreateIPDIssue(orderID uuid.UUID, qty float64, batchID *uuid.UUID, idempotencyKey, notes string, userID uuid.UUID) (*models.IPDMedicationIssue, bool, error) {
	var createdID uuid.UUID
	var duplicate bool

	err := r.db.Transaction(func(tx *gorm.DB) error {
		if idempotencyKey != "" {
			var existing models.IPDMedicationIssue
			if err := tx.Where("idempotency_key = ?", idempotencyKey).First(&existing).Error; err == nil {
				createdID = existing.ID
				duplicate = true
				return nil
			} else if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}
		}

		var order models.IPDMedicationOrder
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&order, "id = ?", orderID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if order.Status != models.MedOrderActive && order.Status != models.MedOrderPartiallyIssued {
			return ErrInvalidState
		}
		if order.MedicineID == nil {
			return ErrNoMedicineLink
		}
		remaining := order.Quantity - order.IssuedQty
		if qty-fefoEpsilon > remaining {
			return ErrOverDispense
		}

		now := time.Now()
		issueNo, err := nextIPDIssueNumber(tx, now.Year())
		if err != nil {
			return err
		}
		issue := models.IPDMedicationIssue{
			IssueNo:        issueNo,
			OrderID:        order.ID,
			AdmissionID:    order.AdmissionID,
			PatientID:      order.PatientID,
			Status:         models.MedIssueCompleted,
			IdempotencyKey: idempotencyKey,
			Notes:          notes,
			IssuedByUserID: userID,
			IssuedAt:       now,
		}
		if err := tx.Create(&issue).Error; err != nil {
			return err
		}

		var med models.Medicine
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&med, "id = ?", *order.MedicineID).Error; err != nil {
			return err
		}
		allocs, err := r.allocateBatches(tx, med.ID, dispenseLine{MedicineID: med.ID, Qty: qty, BatchID: batchID}, now)
		if err != nil {
			return err
		}

		var lineAmount float64
		for _, al := range allocs {
			var b models.MedicineBatch
			if err := tx.First(&b, "id = ?", al.BatchID).Error; err != nil {
				return err
			}
			unit := med.SellingPrice
			if b.SellingPrice != nil {
				unit = *b.SellingPrice
			}
			lineAmount += unit * al.Qty
		}
		lineAmount = roundMoney(lineAmount)
		lineTax := roundMoney(lineAmount * med.TaxRate / 100)

		item := models.IPDMedicationIssueItem{
			IssueID:    issue.ID,
			MedicineID: med.ID,
			Qty:        qty,
			UnitPrice:  roundCost(safeDiv(lineAmount, qty)),
			TaxRate:    med.TaxRate,
			Amount:     lineAmount,
			TaxAmount:  lineTax,
		}
		if err := tx.Create(&item).Error; err != nil {
			return err
		}

		newMedTotal := roundMoney(med.StockQty - qty)
		if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).Update("stock_qty", newMedTotal).Error; err != nil {
			return err
		}
		for _, al := range allocs {
			if err := tx.Create(&models.IPDMedicationIssueBatchAllocation{
				IssueItemID: item.ID,
				BatchID:     al.BatchID,
				BatchNumber: al.BatchNumber,
				Qty:         al.Qty,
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
				ReferenceID:     issue.ID.String(),
				Notes:           "IPD medication issue",
				CreatedByUserID: userID,
			}).Error; err != nil {
				return err
			}
		}

		newIssued := roundMoney(order.IssuedQty + qty)
		newStatus := models.MedOrderPartiallyIssued
		if newIssued+fefoEpsilon >= order.Quantity {
			newStatus = models.MedOrderIssued
		}
		if err := tx.Model(&models.IPDMedicationOrder{}).Where("id = ?", order.ID).
			Updates(map[string]interface{}{"issued_qty": newIssued, "status": newStatus}).Error; err != nil {
			return err
		}

		// IPD bill: charged to the admission, no counter payment at issue time.
		billNo, err := nextBillNumber(tx, now.Year())
		if err != nil {
			return err
		}
		net := roundMoney(lineAmount + lineTax)
		bill := models.Bill{
			BillNo:         billNo,
			PatientID:      order.PatientID,
			AdmissionID:    &order.AdmissionID,
			TotalAmount:    lineAmount,
			TaxAmount:      lineTax,
			NetAmount:      net,
			PaidAmount:     0,
			DueAmount:      net,
			PaymentStatus:  paymentStatusFor(0, net),
			BilledByUserID: userID,
		}
		if err := tx.Create(&bill).Error; err != nil {
			return err
		}
		billItem := models.BillItem{
			BillID:      bill.ID,
			Description: med.Name,
			Quantity:    int(qty),
			Rate:        roundCost(safeDiv(lineAmount, qty)),
			Amount:      lineAmount,
			ServiceType: models.BillServicePharmacy,
		}
		if err := tx.Create(&billItem).Error; err != nil {
			return err
		}
		if err := tx.Model(&models.IPDMedicationIssue{}).Where("id = ?", issue.ID).Update("bill_id", bill.ID).Error; err != nil {
			return err
		}

		createdID = issue.ID
		return nil
	})
	if err != nil {
		return nil, false, err
	}
	full, err := r.loadIPDIssue(createdID)
	return full, duplicate, err
}

func (r *repository) FindIPDIssueByID(id uuid.UUID) (*models.IPDMedicationIssue, error) {
	var issue models.IPDMedicationIssue
	err := r.db.Preload("Order").Preload("Bill").Preload("IssuedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Items.Medicine").Preload("Items.Allocations").
		First(&issue, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &issue, err
}

func (r *repository) ListIPDIssues(f IPDIssueFilter) ([]models.IPDMedicationIssue, error) {
	q := r.db.Preload("Order").Preload("Bill").Preload("IssuedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Items.Medicine").Preload("Items.Allocations").
		Order("created_at desc").Limit(500)
	if f.AdmissionID != "" {
		q = q.Where("admission_id = ?", f.AdmissionID)
	}
	if f.OrderID != "" {
		q = q.Where("order_id = ?", f.OrderID)
	}
	if f.PatientID != "" {
		q = q.Where("patient_id = ?", f.PatientID)
	}
	var list []models.IPDMedicationIssue
	err := q.Find(&list).Error
	return list, err
}

func (r *repository) FindIPDIssueItemByID(id uuid.UUID) (*models.IPDMedicationIssueItem, error) {
	var item models.IPDMedicationIssueItem
	err := r.db.Preload("Medicine").First(&item, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &item, err
}

func (r *repository) SumIPDReturnedQty(itemID uuid.UUID) (float64, error) {
	var total float64
	err := r.db.Model(&models.IPDMedicationReturn{}).
		Where("issue_item_id = ?", itemID).
		Select("COALESCE(SUM(qty), 0)").Scan(&total).Error
	return total, err
}

// ReturnIPDIssue reverses part of an issue: it restocks eligible quantities to
// the original batches, records the return, and posts a negative credit line
// against the original IPD bill. The issue itself is never deleted.
func (r *repository) ReturnIPDIssue(issueID, itemID uuid.UUID, qty float64, reason string, restockable bool, idempotencyKey string, userID uuid.UUID) (*models.IPDMedicationReturn, bool, error) {
	var createdID uuid.UUID
	var duplicate bool

	err := r.db.Transaction(func(tx *gorm.DB) error {
		if idempotencyKey != "" {
			var existing models.IPDMedicationReturn
			if err := tx.Where("idempotency_key = ?", idempotencyKey).First(&existing).Error; err == nil {
				createdID = existing.ID
				duplicate = true
				return nil
			} else if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}
		}

		var issue models.IPDMedicationIssue
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&issue, "id = ?", issueID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if issue.Status != models.MedIssueCompleted {
			return ErrInvalidState
		}
		var item models.IPDMedicationIssueItem
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&item, "id = ?", itemID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if item.IssueID != issue.ID {
			return ErrNotFound
		}
		returned, err := r.sumReturnedTx(tx, itemID)
		if err != nil {
			return err
		}
		if qty-fefoEpsilon > item.Qty-returned {
			return ErrOverDispense
		}

		now := time.Now()
		retNo, err := nextIPDReturnNumber(tx, now.Year())
		if err != nil {
			return err
		}
		ret := models.IPDMedicationReturn{
			ReturnNo:        retNo,
			IssueID:         issue.ID,
			IssueItemID:     itemID,
			MedicineID:      item.MedicineID,
			Qty:             qty,
			Reason:          reason,
			Restockable:     restockable,
			CreatedByUserID: userID,
		}

		if restockable {
			var med models.Medicine
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&med, "id = ?", item.MedicineID).Error; err != nil {
				return err
			}
			var allocs []models.IPDMedicationIssueBatchAllocation
			if err := tx.Where("issue_item_id = ?", itemID).Order("qty desc").Find(&allocs).Error; err != nil {
				return err
			}
			var allocTotal float64
			for _, a := range allocs {
				allocTotal += a.Qty
			}
			newMedTotal := med.StockQty
			for _, a := range allocs {
				share := 0.0
				if allocTotal > 0 {
					share = roundMoney(a.Qty / allocTotal * qty)
				}
				if share <= fefoEpsilon {
					continue
				}
				var b models.MedicineBatch
				if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&b, "id = ?", a.BatchID).Error; err != nil {
					return err
				}
				if err := tx.Model(&models.MedicineBatch{}).Where("id = ?", b.ID).
					Update("remaining_qty", roundMoney(b.RemainingQty+share)).Error; err != nil {
					return err
				}
				newMedTotal += share
				if ret.BatchID == nil {
					batchID := a.BatchID
					ret.BatchID = &batchID
				}
				if err := tx.Create(&models.InventoryTransaction{
					MedicineID:      med.ID,
					BatchID:         &a.BatchID,
					Type:            models.InventoryReturn,
					Quantity:        share,
					BalanceAfter:    roundMoney(newMedTotal),
					BatchNumber:     a.BatchNumber,
					ReferenceID:     ret.ReturnNo,
					Notes:           "IPD medicine return",
					CreatedByUserID: userID,
				}).Error; err != nil {
					return err
				}
			}
			// If the issue had no batch allocations (legacy), still restore the
			// cached balance so stock never leaks.
			if len(allocs) == 0 {
				newMedTotal += qty
			}
			if err := tx.Model(&models.Medicine{}).Where("id = ?", med.ID).
				Update("stock_qty", roundMoney(newMedTotal)).Error; err != nil {
				return err
			}
			ret.RestockedQty = qty
		} else {
			ret.NonRestockableQty = qty
		}

		// Billing adjustment: a negative credit line on the original IPD bill.
		if issue.BillID != nil {
			var bill models.Bill
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&bill, "id = ?", *issue.BillID).Error; err != nil {
				return err
			}
			refund := roundMoney(qty * item.UnitPrice)
			tax := roundMoney(refund * item.TaxRate / 100)
			credit := models.BillItem{
				BillID:      bill.ID,
				Description: "Medicine return: " + item.Medicine.Name,
				Quantity:    int(qty),
				Rate:        -item.UnitPrice,
				Amount:      -refund,
				ServiceType: models.BillServicePharmacy,
			}
			if err := tx.Create(&credit).Error; err != nil {
				return err
			}
			newTotal := roundMoney(bill.TotalAmount - refund)
			newTax := roundMoney(bill.TaxAmount - tax)
			newNet := roundMoney(newTotal + newTax - bill.Discount)
			if newNet < 0 {
				newNet = 0
			}
			newDue := roundMoney(newNet - bill.PaidAmount)
			status := paymentStatusFor(bill.PaidAmount, newNet)
			if err := tx.Model(&models.Bill{}).Where("id = ?", bill.ID).Updates(map[string]interface{}{
				"total_amount":   newTotal,
				"tax_amount":     newTax,
				"net_amount":     newNet,
				"due_amount":     newDue,
				"payment_status": status,
			}).Error; err != nil {
				return err
			}
			ret.BillingAdjusted = true
			ret.AdjustedByUserID = &userID
			ret.AdjustedAt = &now
		}

		if err := tx.Create(&ret).Error; err != nil {
			return err
		}
		createdID = ret.ID
		return nil
	})
	if err != nil {
		return nil, false, err
	}
	full, err := r.loadIPDReturn(createdID)
	return full, duplicate, err
}

func (r *repository) sumReturnedTx(tx *gorm.DB, itemID uuid.UUID) (float64, error) {
	var total float64
	err := tx.Model(&models.IPDMedicationReturn{}).
		Where("issue_item_id = ?", itemID).
		Select("COALESCE(SUM(qty), 0)").Scan(&total).Error
	return total, err
}

func (r *repository) loadIPDIssue(id uuid.UUID) (*models.IPDMedicationIssue, error) {
	var issue models.IPDMedicationIssue
	err := r.db.
		Preload("Order").
		Preload("Bill").
		Preload("IssuedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Items.Medicine").
		Preload("Items.Allocations").
		First(&issue, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &issue, nil
}

func (r *repository) loadIPDReturn(id uuid.UUID) (*models.IPDMedicationReturn, error) {
	var ret models.IPDMedicationReturn
	err := r.db.
		Preload("Issue").
		Preload("AdjustedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("CreatedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		First(&ret, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &ret, nil
}

// nextIPDIssueNumber increments the yearly IPD issue counter inside the given
// transaction so the issue number is generated atomically with the issue.
func nextIPDIssueNumber(tx *gorm.DB, year int) (string, error) {
	var counter models.IPDMedicationIssueCounter
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		FirstOrCreate(&counter, models.IPDMedicationIssueCounter{Year: year}).Error; err != nil {
		return "", err
	}
	counter.LastNumber++
	if err := tx.Save(&counter).Error; err != nil {
		return "", err
	}
	return "IPH-" + strconv.Itoa(year) + "-" + padIssue(counter.LastNumber), nil
}

// nextIPDReturnNumber increments the yearly IPD return counter.
func nextIPDReturnNumber(tx *gorm.DB, year int) (string, error) {
	var counter models.IPDMedicationReturnCounter
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		FirstOrCreate(&counter, models.IPDMedicationReturnCounter{Year: year}).Error; err != nil {
		return "", err
	}
	counter.LastNumber++
	if err := tx.Save(&counter).Error; err != nil {
		return "", err
	}
	return "IPR-" + strconv.Itoa(year) + "-" + padBill(counter.LastNumber), nil
}

// padIssue pads a sequence number to 6 digits, mirroring the bill format.
func padIssue(n int) string {
	s := strconv.Itoa(n)
	if len(s) >= 6 {
		return s
	}
	return strings.Repeat("0", 6-len(s)) + s
}
