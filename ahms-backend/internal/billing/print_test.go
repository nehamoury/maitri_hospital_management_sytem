package billing

import (
	"strings"
	"testing"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

func TestRenderBillHTMLEscapesAndTotals(t *testing.T) {
	pid := uuid.New()
	b := &models.Bill{
		BaseModel:     models.BaseModel{ID: pid, CreatedAt: time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)},
		BillNo:        "BILL-2026-000007",
		TotalAmount:   200,
		TaxAmount:     20,
		Discount:      10,
		NetAmount:     210,
		PaidAmount:    210,
		DueAmount:     0,
		PaymentStatus: models.BillPaid,
		Patient:       models.Patient{FullName: "Ravi <Patient>", UHID: "UH-1", Mobile: "9999999999", Gender: "MALE", Age: 40},
		Items: []models.BillItem{
			{Description: "Triphala Churna", Quantity: 2, Rate: 100, Amount: 200, ServiceType: models.BillServicePharmacy},
		},
	}
	html := renderBillHTML(b)
	if !strings.Contains(html, "BILL-2026-000007") {
		t.Error("bill number missing")
	}
	if strings.Contains(html, "<Patient>") {
		t.Error("patient name must be HTML-escaped")
	}
	if !strings.Contains(html, "Ravi &lt;Patient&gt;") {
		t.Error("expected escaped patient name")
	}
	if !strings.Contains(html, "Triphala Churna") {
		t.Error("line item missing")
	}
	if !strings.Contains(html, "₹210.00") {
		t.Error("net amount not rendered")
	}
	if !strings.Contains(html, models.BillPaid) {
		t.Error("payment status not rendered")
	}
}

func TestRenderBillPDFProducesPDF(t *testing.T) {
	b := &models.Bill{
		BaseModel:     models.BaseModel{ID: uuid.New(), CreatedAt: time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)},
		BillNo:        "BILL-2026-000042",
		TotalAmount:   200,
		TaxAmount:     20,
		Discount:      10,
		NetAmount:     210,
		PaidAmount:    210,
		DueAmount:     0,
		PaymentStatus: models.BillPaid,
		Patient:       models.Patient{FullName: "Ravi", UHID: "UH-1", Mobile: "9999999999", Gender: "MALE", Age: 40},
		Items: []models.BillItem{
			{Description: "Triphala Churna", Quantity: 2, Rate: 100, Amount: 200, ServiceType: models.BillServicePharmacy},
		},
	}
	data, err := renderBillPDF(b)
	if err != nil {
		t.Fatalf("render pdf failed: %v", err)
	}
	if len(data) < 5 || string(data[:5]) != "%PDF-" {
		t.Fatalf("expected PDF output, got %d bytes", len(data))
	}
}
