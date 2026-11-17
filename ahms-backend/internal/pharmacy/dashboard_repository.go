package pharmacy

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"gorm.io/gorm"
)

const (
	dashboardQueueLimit    = 12
	dashboardActivityLimit = 20
	nearExpiryWindowDays   = 90
)

// Dashboard aggregates every number the pharmacist dashboard shows. It is
// deliberately one round-trip: the counter screens are refreshed often.
func (r *repository) Dashboard(scope *models.DataScope) (*PharmacyDashboard, error) {
	now := time.Now()
	startOfDay := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())

	out := &PharmacyDashboard{}

	// GORM's Count writes an int64; the dashboard exposes plain ints.
	countInto := func(q *gorm.DB, dst *int) error {
		var n int64
		if err := q.Count(&n).Error; err != nil {
			return err
		}
		*dst = int(n)
		return nil
	}

	// ── Prescription queue ────────────────────────────────────────────────
	// The active queue is everything still awaiting pharmacy action. CANCELLED
	// and DISPENSED prescriptions are deliberately excluded.
	queueStatuses := []string{
		models.PrescriptionPrescribed,
		models.PrescriptionVerified,
		models.PrescriptionPartiallyDispensed,
	}
	rxBase := func() *gorm.DB {
		q := r.db.Model(&models.Prescription{}).
			Where("prescriptions.status IN ?", queueStatuses)
		return applyDoctorScope(q, scope)
	}
	if err := countInto(rxBase().
		Where("prescriptions.status = ?", models.PrescriptionPrescribed), &out.Prescribed); err != nil {
		return nil, err
	}
	if err := countInto(rxBase().
		Where("prescriptions.status = ?", models.PrescriptionVerified), &out.Verified); err != nil {
		return nil, err
	}
	if err := countInto(rxBase().
		Where("prescriptions.status = ?", models.PrescriptionPartiallyDispensed), &out.PartiallyDispensed); err != nil {
		return nil, err
	}
	out.PendingPrescriptions = out.Prescribed + out.Verified

	var queue []models.Prescription
	queueQuery := r.db.
		Preload("Encounter.Patient").
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Items").
		Where("prescriptions.status IN ?", queueStatuses)
	queueQuery = applyDoctorScope(queueQuery, scope)
	if err := queueQuery.
		Order("prescriptions.created_at asc").
		Limit(dashboardQueueLimit).
		Find(&queue).Error; err != nil {
		return nil, err
	}
	out.Queue = make([]DashboardQueueItem, 0, len(queue))
	for i := range queue {
		rx := &queue[i]
		out.Queue = append(out.Queue, DashboardQueueItem{
			ID:             rx.ID.String(),
			PrescriptionNo: "RX-" + strings.ToUpper(rx.ID.String()[:8]),
			PatientName:    rx.Encounter.Patient.FullName,
			PatientUHID:    rx.Encounter.Patient.UHID,
			DoctorName:     rx.Doctor.User.FullName,
			Status:         rx.Status,
			ItemCount:      len(rx.Items),
			CreatedAt:      rx.CreatedAt,
		})
	}

	// ── Inventory health ──────────────────────────────────────────────────
	if err := countInto(r.db.Model(&models.Medicine{}), &out.TotalMedicines); err != nil {
		return nil, err
	}
	if err := countInto(r.db.Model(&models.Medicine{}).
		Where("stock_qty > 0.001 AND stock_qty <= low_stock_threshold"), &out.LowStock); err != nil {
		return nil, err
	}
	if err := countInto(r.db.Model(&models.Medicine{}).
		Where("stock_qty <= 0.001"), &out.OutOfStock); err != nil {
		return nil, err
	}
	out.HealthyStock = out.TotalMedicines - out.LowStock - out.OutOfStock
	if out.HealthyStock < 0 {
		out.HealthyStock = 0
	}

	cutoff := now.AddDate(0, 0, nearExpiryWindowDays)
	if err := countInto(r.db.Model(&models.MedicineBatch{}).
		Where("status = ? AND remaining_qty > 0.001 AND expiry_date IS NOT NULL AND expiry_date > ? AND expiry_date <= ?",
			models.BatchActive, now, cutoff), &out.ExpiringBatches); err != nil {
		return nil, err
	}
	if err := countInto(r.db.Model(&models.MedicineBatch{}).
		Where("remaining_qty > 0.001 AND expiry_date IS NOT NULL AND expiry_date <= ?", now), &out.ExpiredBatches); err != nil {
		return nil, err
	}

	// ── Dispensing & sales for today ──────────────────────────────────────
	if err := countInto(r.db.Model(&models.Dispensing{}).
		Where("status = ? AND dispensed_at >= ?", models.DispensingCompleted, startOfDay), &out.DispensedToday); err != nil {
		return nil, err
	}
	var sales struct {
		Net  float64
		Paid float64
		Due  float64
	}
	if err := r.db.Model(&models.Bill{}).
		Select("COALESCE(SUM(net_amount),0) AS net, COALESCE(SUM(paid_amount),0) AS paid, COALESCE(SUM(due_amount),0) AS due").
		Where("bill_type = ? AND deleted_at IS NULL AND created_at >= ?", models.BillTypePharmacy, startOfDay).
		Scan(&sales).Error; err != nil {
		return nil, err
	}
	out.SalesToday = roundMoney(sales.Net)
	out.CollectedToday = roundMoney(sales.Paid)
	out.DueToday = roundMoney(sales.Due)

	if err := countInto(r.db.Model(&models.PurchaseInvoice{}).
		Where("status = ?", models.PurchaseDraft), &out.PendingPurchases); err != nil {
		return nil, err
	}

	// Stock mismatch: cached stock_qty drifted from the batch ledger. Receipts
	// recompute the cache, so any difference means a manual edit or a partial
	// migration — exactly the rows a pharmacist should recount.
	if err := countInto(r.db.Model(&models.Medicine{}).
		Where(`ABS(medicines.stock_qty - COALESCE((
			SELECT SUM(b.remaining_qty) FROM medicine_batches b
			WHERE b.medicine_id = medicines.id
			  AND b.deleted_at IS NULL
			  AND b.status = ?
			  AND (b.expiry_date IS NULL OR b.expiry_date > ?)
		), 0)) > 0.001`, models.BatchActive, now), &out.StockMismatch); err != nil {
		return nil, err
	}

	activity, err := r.recentActivity(dashboardActivityLimit)
	if err != nil {
		return nil, err
	}
	out.Activity = activity

	return out, nil
}

// recentActivity merges dispensing, stock movements and purchase invoices into
// one time-ordered feed. Dispense movements are skipped in the ledger query so
// the same event never appears twice.
func (r *repository) recentActivity(limit int) ([]DashboardActivity, error) {
	events := make([]DashboardActivity, 0, limit*2)

	var dispensings []models.Dispensing
	if err := r.db.
		Preload("Items").
		Preload("Bill").
		Preload("CreatedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Order("dispensed_at desc").
		Limit(limit).
		Find(&dispensings).Error; err != nil {
		return nil, err
	}
	for i := range dispensings {
		d := &dispensings[i]
		title := "Medicines dispensed"
		if d.Status == models.DispensingReversed {
			title = "Dispensing returned"
		}
		ref := ""
		if d.Bill.BillNo != "" {
			ref = d.Bill.BillNo
		}
		events = append(events, DashboardActivity{
			ID:        "disp-" + d.ID.String(),
			Kind:      "DISPENSE",
			Title:     title,
			Detail:    fmt.Sprintf("%d medicine line(s) issued", len(d.Items)),
			Reference: ref,
			User:      d.CreatedBy.FullName,
			CreatedAt: d.DispensedAt,
		})
	}

	var txns []models.InventoryTransaction
	if err := r.db.
		Preload("Medicine").
		Preload("CreatedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Where("type <> ?", models.InventoryDispense).
		Order("created_at desc").
		Limit(limit).
		Find(&txns).Error; err != nil {
		return nil, err
	}
	for i := range txns {
		t := &txns[i]
		events = append(events, DashboardActivity{
			ID:        "txn-" + t.ID.String(),
			Kind:      t.Type,
			Title:     activityTitle(t.Type),
			Detail:    fmt.Sprintf("%s · %g %s", t.Medicine.Name, t.Quantity, t.BatchNumber),
			Reference: t.Notes,
			User:      t.CreatedBy.FullName,
			CreatedAt: t.CreatedAt,
		})
	}

	var invoices []models.PurchaseInvoice
	if err := r.db.
		Preload("Supplier").
		Order("created_at desc").
		Limit(limit).
		Find(&invoices).Error; err != nil {
		return nil, err
	}
	for i := range invoices {
		p := &invoices[i]
		title := "Purchase drafted"
		if p.Status == models.PurchaseFinalized {
			title = "Purchase finalized"
		} else if p.Status == models.PurchaseCancelled {
			title = "Purchase cancelled"
		}
		events = append(events, DashboardActivity{
			ID:        "pur-" + p.ID.String(),
			Kind:      "PURCHASE",
			Title:     title,
			Detail:    fmt.Sprintf("%s · ₹%.2f", p.Supplier.Name, p.TotalAmount),
			Reference: p.InvoiceNumber,
			CreatedAt: p.CreatedAt,
		})
	}

	sort.SliceStable(events, func(a, b int) bool { return events[a].CreatedAt.After(events[b].CreatedAt) })
	if len(events) > limit {
		events = events[:limit]
	}
	return events, nil
}

func activityTitle(kind string) string {
	switch kind {
	case models.InventoryPurchase:
		return "Stock received"
	case models.InventoryReturn:
		return "Medicine returned to stock"
	case models.InventoryAdjustment:
		return "Stock adjusted (recount)"
	case models.InventoryWriteOff:
		return "Stock written off"
	case models.InventoryPurchaseRet:
		return "Returned to supplier"
	default:
		return "Stock movement"
	}
}
