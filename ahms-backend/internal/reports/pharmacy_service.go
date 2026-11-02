package reports

import (
	"fmt"
)

// PurchaseRegisterReport is the supplier-purchase register for the range.
type PurchaseRegisterReport struct {
	From       string                `json:"from"`
	To         string                `json:"to"`
	Rows       []PurchaseRegisterRow `json:"rows"`
	TotalValue float64               `json:"total_value"`
	Table      ReportTable           `json:"table"`
}

// SalesRegisterReport is the pharmacy sales/dispensing register with margin.
type SalesRegisterReport struct {
	From         string             `json:"from"`
	To           string             `json:"to"`
	Rows         []SalesRegisterRow `json:"rows"`
	TotalRevenue float64            `json:"total_revenue"`
	TotalCost    float64            `json:"total_cost"`
	TotalMargin  float64            `json:"total_margin"`
	Table        ReportTable        `json:"table"`
}

// StockValuationReport values live batch stock at cost and retail.
type StockValuationReport struct {
	Rows        []ValuationRow `json:"rows"`
	TotalCost   float64        `json:"total_cost"`
	TotalRetail float64        `json:"total_retail"`
	TotalMargin float64        `json:"total_margin"`
	Table       ReportTable    `json:"table"`
}

func (s *service) PurchaseRegister(f Filters) (*PurchaseRegisterReport, error) {
	from, to := fmtF(f)
	rows, err := s.repo.PurchaseRegister(f)
	if err != nil {
		return nil, err
	}
	rep := &PurchaseRegisterReport{From: from, To: to, Rows: rows}
	cols := []string{"Date", "Invoice", "Supplier", "Medicine", "Batch", "Qty", "Unit Cost", "Line Total"}
	rt := make([][]string, 0, len(rows)+1)
	for _, rw := range rows {
		rep.TotalValue += rw.LineTotal
		rt = append(rt, []string{
			rw.Date.Format("2006-01-02"), rw.InvoiceNumber, rw.SupplierName, rw.MedicineName,
			rw.BatchNumber, ftoa(rw.Qty), money(rw.UnitCost), money(rw.LineTotal),
		})
	}
	rt = append(rt, []string{"Total", "", "", "", "", "", "", money(rep.TotalValue)})
	rep.Table = ReportTable{Title: fmt.Sprintf("Purchase Register %s – %s", from, to), Columns: cols, Rows: rt}
	return rep, nil
}

func (s *service) SalesRegister(f Filters) (*SalesRegisterReport, error) {
	from, to := fmtF(f)
	rows, err := s.repo.SalesRegister(f)
	if err != nil {
		return nil, err
	}
	rep := &SalesRegisterReport{From: from, To: to, Rows: rows}
	cols := []string{"Date", "Bill", "Medicine", "Qty", "Revenue", "Cost", "Margin"}
	rt := make([][]string, 0, len(rows)+1)
	for _, rw := range rows {
		revenue := rw.Revenue + rw.Tax
		margin := revenue - rw.Cost
		rep.TotalRevenue += revenue
		rep.TotalCost += rw.Cost
		rt = append(rt, []string{
			rw.DispensedAt.Format("2006-01-02"), rw.BillNo, rw.MedicineName,
			ftoa(rw.Qty), money(revenue), money(rw.Cost), money(margin),
		})
	}
	rep.TotalMargin = rep.TotalRevenue - rep.TotalCost
	rt = append(rt, []string{"Total", "", "", "", money(rep.TotalRevenue), money(rep.TotalCost), money(rep.TotalMargin)})
	rep.Table = ReportTable{Title: fmt.Sprintf("Pharmacy Sales Register %s – %s", from, to), Columns: cols, Rows: rt}
	return rep, nil
}

func (s *service) StockValuation() (*StockValuationReport, error) {
	rows, err := s.repo.StockValuation()
	if err != nil {
		return nil, err
	}
	rep := &StockValuationReport{Rows: rows}
	cols := []string{"Medicine", "Unit", "Qty", "Cost Value", "Retail Value", "Margin"}
	rt := make([][]string, 0, len(rows)+1)
	for _, rw := range rows {
		rep.TotalCost += rw.CostValue
		rep.TotalRetail += rw.RetailValue
		rt = append(rt, []string{
			rw.MedicineName, rw.Unit, ftoa(rw.Qty),
			money(rw.CostValue), money(rw.RetailValue), money(rw.RetailValue - rw.CostValue),
		})
	}
	rep.TotalMargin = rep.TotalRetail - rep.TotalCost
	rt = append(rt, []string{"Total", "", "", money(rep.TotalCost), money(rep.TotalRetail), money(rep.TotalMargin)})
	rep.Table = ReportTable{Title: "Pharmacy Stock Valuation (Weighted Cost)", Columns: cols, Rows: rt}
	return rep, nil
}
