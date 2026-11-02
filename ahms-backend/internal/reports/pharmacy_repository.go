package reports

import (
	"time"
)

// ---- Pharmacy report rows (batch-aware) ----

// PurchaseRegisterRow is one finalized purchase line in the range.
type PurchaseRegisterRow struct {
	Date          time.Time
	InvoiceNumber string
	SupplierName  string
	MedicineName  string
	BatchNumber   string
	Qty           float64
	UnitCost      float64
	LineTotal     float64
}

// SalesRegisterRow is one dispensed medicine line with revenue and cost, so
// the margin falls out of it. Reversed dispensings are excluded.
type SalesRegisterRow struct {
	DispensedAt  time.Time
	BillNo       string
	MedicineName string
	Qty          float64
	Revenue      float64
	Tax          float64
	Cost         float64
}

// ValuationRow values one medicine's live (non-expired, active) batches at cost
// and retail, giving both the stock valuation and the unrealised margin.
type ValuationRow struct {
	MedicineName string
	Unit         string
	Qty          float64
	CostValue    float64
	RetailValue  float64
}

// PurchaseRegister lists every line of FINALIZED purchase invoices whose
// invoice date falls in the range.
func (r *repository) PurchaseRegister(f Filters) ([]PurchaseRegisterRow, error) {
	start, end := dayRange(f)
	var rows []PurchaseRegisterRow
	err := r.db.Table("purchase_invoice_items pii").
		Select(`pi.invoice_date AS date, pi.invoice_number, COALESCE(s.name,'') AS supplier_name,
			COALESCE(m.name,'') AS medicine_name, pii.batch_number, pii.received_base_units AS qty,
			pii.unit_cost, pii.line_total`).
		Joins("JOIN purchase_invoices pi ON pi.id = pii.purchase_invoice_id").
		Joins("LEFT JOIN suppliers s ON s.id = pi.supplier_id").
		Joins("LEFT JOIN medicines m ON m.id = pii.medicine_id").
		Where("pii.deleted_at IS NULL AND pi.deleted_at IS NULL AND pi.status = ? AND pi.invoice_date >= ? AND pi.invoice_date < ?", "FINALIZED", start, end).
		Order("pi.invoice_date DESC, pi.invoice_number").
		Scan(&rows).Error
	return rows, err
}

// SalesRegister lists completed dispensing lines with revenue, tax and the
// weighted cost drawn from the batches actually consumed (FEFO allocations).
func (r *repository) SalesRegister(f Filters) ([]SalesRegisterRow, error) {
	start, end := dayRange(f)
	var rows []SalesRegisterRow
	err := r.db.Table("dispensing_items di").
		Select(`d.dispensed_at AS dispensed_at, COALESCE(b.bill_no,'') AS bill_no,
			COALESCE(m.name,'') AS medicine_name, di.dispensed_qty AS qty,
			di.amount AS revenue, di.tax_amount AS tax, COALESCE(cost.c,0) AS cost`).
		Joins("JOIN dispensings d ON d.id = di.dispensing_id").
		Joins("LEFT JOIN bills b ON b.id = d.bill_id").
		Joins("LEFT JOIN medicines m ON m.id = di.medicine_id").
		Joins("LEFT JOIN (SELECT al.dispensing_item_id AS item_id, SUM(al.qty * mb.purchase_price) AS c FROM dispensing_batch_allocations al JOIN medicine_batches mb ON mb.id = al.batch_id GROUP BY al.dispensing_item_id) cost ON cost.item_id = di.id").
		Where("d.deleted_at IS NULL AND di.deleted_at IS NULL AND d.status = ? AND d.dispensed_at >= ? AND d.dispensed_at < ?", "COMPLETED", start, end).
		Order("d.dispensed_at DESC").
		Scan(&rows).Error
	return rows, err
}

// StockValuation values live batch stock at weighted cost and current selling
// price, grouped per medicine. Expired and depleted batches are excluded.
func (r *repository) StockValuation() ([]ValuationRow, error) {
	now := time.Now()
	var rows []ValuationRow
	err := r.db.Table("medicine_batches mb").
		Select(`COALESCE(m.name,'') AS medicine_name, COALESCE(m.unit,'') AS unit,
			SUM(mb.remaining_qty) AS qty,
			SUM(mb.remaining_qty * mb.purchase_price) AS cost_value,
			SUM(mb.remaining_qty * COALESCE(mb.selling_price, m.selling_price)) AS retail_value`).
		Joins("JOIN medicines m ON m.id = mb.medicine_id").
		Where("mb.deleted_at IS NULL AND m.deleted_at IS NULL AND m.is_active = ? AND mb.status = ? AND mb.remaining_qty > 0", true, "ACTIVE").
		Where("mb.expiry_date IS NULL OR mb.expiry_date > ?", now).
		Group("m.id, m.name, m.unit").
		Order("m.name ASC").
		Scan(&rows).Error
	return rows, err
}
