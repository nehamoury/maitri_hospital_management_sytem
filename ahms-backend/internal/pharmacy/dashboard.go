package pharmacy

import "time"

// PharmacyDashboard is the single payload the pharmacist dashboard renders.
// Everything is computed server-side so the UI never has to page through the
// full medicine, prescription or bill catalogue.
type PharmacyDashboard struct {
	// PendingPrescriptions is the active dispensing backlog: everything that is
	// still PRESCRIBED or VERIFIED (cancelled prescriptions are never counted).
	PendingPrescriptions int `json:"pending_prescriptions"`
	// Prescribed and Verified break the backlog down by lifecycle stage.
	Prescribed         int     `json:"prescribed"`
	Verified           int     `json:"verified"`
	PartiallyDispensed int     `json:"partially_dispensed"`
	TotalMedicines     int     `json:"total_medicines"`
	LowStock           int     `json:"low_stock"`
	OutOfStock         int     `json:"out_of_stock"`
	HealthyStock       int     `json:"healthy_stock"`
	ExpiringBatches    int     `json:"expiring_batches"`
	ExpiredBatches     int     `json:"expired_batches"`
	DispensedToday     int     `json:"dispensed_today"`
	SalesToday         float64 `json:"sales_today"`
	CollectedToday     float64 `json:"collected_today"`
	DueToday           float64 `json:"due_today"`
	PendingPurchases   int     `json:"pending_purchases"`
	// StockMismatch counts medicines whose cached stock_qty no longer equals the
	// sum of their dispensable batch balances (a recount/verification trigger).
	StockMismatch int `json:"stock_mismatch"`

	Queue    []DashboardQueueItem `json:"queue"`
	Activity []DashboardActivity  `json:"activity"`
}

// DashboardQueueItem is one prescription waiting at the pharmacy counter.
type DashboardQueueItem struct {
	ID             string    `json:"id"`
	PrescriptionNo string    `json:"prescription_no"`
	PatientName    string    `json:"patient_name"`
	PatientUHID    string    `json:"patient_uh_id"`
	DoctorName     string    `json:"doctor_name"`
	Status         string    `json:"status"`
	ItemCount      int       `json:"item_count"`
	CreatedAt      time.Time `json:"created_at"`
}

// DashboardActivity is a recent pharmacy movement (dispense, receipt,
// adjustment, purchase), already humanised for the activity feed.
type DashboardActivity struct {
	ID        string    `json:"id"`
	Kind      string    `json:"kind"`
	Title     string    `json:"title"`
	Detail    string    `json:"detail"`
	Reference string    `json:"reference"`
	User      string    `json:"user"`
	CreatedAt time.Time `json:"created_at"`
}
