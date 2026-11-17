package pharmacy

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// PatientDispensingHistoryResponse is the pharmacy counter's read-only view of
// one patient's medication history: completed dispensing events plus the
// returns/refunds recorded against them.
type PatientDispensingHistoryResponse struct {
	PatientID            string                    `json:"patient_id"`
	Dispensings          []PatientDispensingEntry  `json:"dispensings"`
	Returns              []PatientDispensingReturn `json:"returns"`
	TotalDispensedAmount float64                   `json:"total_dispensed_amount"`
}

// PatientDispensingEntry is one dispensing event.
type PatientDispensingEntry struct {
	ID                 string                  `json:"id"`
	PrescriptionID     string                  `json:"prescription_id"`
	PrescriptionStatus string                  `json:"prescription_status"`
	Status             string                  `json:"status"`
	DispensedAt        string                  `json:"dispensed_at"`
	BillNo             string                  `json:"bill_no,omitempty"`
	BillID             string                  `json:"bill_id,omitempty"`
	NetAmount          float64                 `json:"net_amount"`
	DispensedBy        string                  `json:"dispensed_by"`
	Notes              string                  `json:"notes,omitempty"`
	Items              []PatientDispensingItem `json:"items"`
}

// PatientDispensingItem is a medicine line within a dispensing event.
type PatientDispensingItem struct {
	Medicine     string   `json:"medicine"`
	Quantity     float64  `json:"quantity"`
	UnitPrice    float64  `json:"unit_price"`
	Amount       float64  `json:"amount"`
	BatchNumbers []string `json:"batch_numbers,omitempty"`
}

// PatientDispensingReturn is a reversed dispensing with its recorded reason.
type PatientDispensingReturn struct {
	DispensingID string                  `json:"dispensing_id"`
	ReturnedAt   string                  `json:"returned_at"`
	Reason       string                  `json:"reason"`
	BillNo       string                  `json:"bill_no,omitempty"`
	RefundAmount float64                 `json:"refund_amount"`
	Items        []PatientDispensingItem `json:"items"`
}

// PatientDispensingHistory loads the patient's dispensing and return history.
// Access is bounded by the caller's data scope so a doctor can only read
// patients they have encountered; pharmacy/admin roles get the full patient
// history for their tenant.
func (r *repository) PatientDispensingHistory(patientID uuid.UUID, scope *models.DataScope) (*PatientDispensingHistoryResponse, error) {
	var patient models.Patient
	patientQuery := r.db.Where("patients.id = ?", patientID)
	if scope != nil && scope.DoctorID != nil {
		patientQuery = patientQuery.Where(
			"EXISTS (SELECT 1 FROM encounters WHERE encounters.patient_id = patients.id AND encounters.doctor_id = ? AND encounters.deleted_at IS NULL)",
			*scope.DoctorID,
		)
	}
	if err := patientQuery.First(&patient).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	var dispensings []models.Dispensing
	if err := r.db.
		Preload("Items.Medicine").
		Preload("Items.Allocations").
		Preload("Bill").
		Preload("CreatedBy").
		Preload("Prescription").
		Where("patient_id = ?", patientID).
		Order("dispensed_at desc").
		Find(&dispensings).Error; err != nil {
		return nil, err
	}

	out := &PatientDispensingHistoryResponse{
		PatientID:   patient.ID.String(),
		Dispensings: make([]PatientDispensingEntry, 0, len(dispensings)),
		Returns:     make([]PatientDispensingReturn, 0),
	}

	returnReasons, err := r.returnReasons(dispensings)
	if err != nil {
		return nil, err
	}

	for i := range dispensings {
		d := &dispensings[i]
		entry := toPatientDispensingEntry(d)
		out.Dispensings = append(out.Dispensings, entry)
		if d.Status == models.DispensingReversed {
			out.Returns = append(out.Returns, PatientDispensingReturn{
				DispensingID: d.ID.String(),
				ReturnedAt:   d.UpdatedAt.Format(time.RFC3339),
				Reason:       returnReasons[d.ID.String()],
				BillNo:       entry.BillNo,
				RefundAmount: entry.NetAmount,
				Items:        entry.Items,
			})
		}
		if d.Status == models.DispensingCompleted {
			out.TotalDispensedAmount += d.Bill.NetAmount
		}
	}
	return out, nil
}

// returnReasons maps dispensing id -> the reason captured when the return was
// posted. Returns write one RETURN ledger row per batch carrying the reason in
// the notes, so the first row per dispensing is enough.
func (r *repository) returnReasons(dispensings []models.Dispensing) (map[string]string, error) {
	ids := make([]string, 0)
	for i := range dispensings {
		if dispensings[i].Status == models.DispensingReversed {
			ids = append(ids, dispensings[i].ID.String())
		}
	}
	out := map[string]string{}
	if len(ids) == 0 {
		return out, nil
	}
	var txs []models.InventoryTransaction
	if err := r.db.
		Where("type = ? AND reference_id IN ?", models.InventoryReturn, ids).
		Order("created_at asc").
		Find(&txs).Error; err != nil {
		return nil, err
	}
	for i := range txs {
		t := &txs[i]
		if _, exists := out[t.ReferenceID]; exists {
			continue
		}
		reason := strings.TrimSpace(strings.TrimPrefix(t.Notes, "returned to stock:"))
		if reason == "" {
			reason = "Medicine returned to pharmacy stock"
		}
		out[t.ReferenceID] = reason
	}
	return out, nil
}

func toPatientDispensingEntry(d *models.Dispensing) PatientDispensingEntry {
	entry := PatientDispensingEntry{
		ID:                 d.ID.String(),
		PrescriptionID:     d.PrescriptionID.String(),
		PrescriptionStatus: d.Prescription.Status,
		Status:             d.Status,
		DispensedAt:        d.DispensedAt.Format(time.RFC3339),
		Notes:              d.Notes,
	}
	if d.Bill.ID != uuid.Nil {
		entry.BillID = d.Bill.ID.String()
		entry.BillNo = d.Bill.BillNo
		entry.NetAmount = d.Bill.NetAmount
	}
	if d.CreatedBy.ID != uuid.Nil {
		entry.DispensedBy = d.CreatedBy.FullName
	}
	for i := range d.Items {
		it := &d.Items[i]
		item := PatientDispensingItem{
			Medicine:  it.Medicine.Name,
			Quantity:  it.DispensedQty,
			UnitPrice: it.UnitPrice,
			Amount:    it.Amount,
		}
		for j := range it.Allocations {
			item.BatchNumbers = append(item.BatchNumbers, it.Allocations[j].BatchNumber)
		}
		entry.Items = append(entry.Items, item)
	}
	return entry
}

// PatientDispensingHistory returns the patient's pharmacy medication history.
func (s *service) PatientDispensingHistory(patientID uuid.UUID, scope *models.DataScope) (*PatientDispensingHistoryResponse, error) {
	return s.repo.PatientDispensingHistory(patientID, scope)
}

// PatientDispensingHistory godoc
// @Summary      Patient dispensing and medicine-return history
// @Description  Read-only pharmacy history for a patient: completed dispensings and recorded returns.
// @Tags         pharmacy
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Patient ID"
// @Success      200 {object} utils.APIResponse{data=PatientDispensingHistoryResponse}
// @Failure      404 {object} utils.APIResponse
// @Router       /patients/{id}/pharmacy-history [get]
func (h *Handler) PatientDispensingHistory(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid patient id")
		return
	}
	out, err := h.service.PatientDispensingHistory(id, pharmacyScope(c))
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "patient not found")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch patient pharmacy history")
		return
	}
	utils.Success(c, http.StatusOK, "patient pharmacy history fetched", out)
}
