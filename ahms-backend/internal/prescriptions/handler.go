package prescriptions

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/ahms/backend/internal/audit"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// Handler wires HTTP requests to the prescriptions Service.
type Handler struct {
	service Service
	audit   *audit.Recorder
}

// NewHandler builds a Handler.
func NewHandler(service Service) *Handler {
	return &Handler{service: service}
}

// SetAuditRecorder attaches the audit recorder used to log data changes.
func (h *Handler) SetAuditRecorder(r *audit.Recorder) { h.audit = r }

// scopeFromContext extracts the DataScope injected by DataScopeMiddleware.
func scopeFromContext(c *gin.Context) *models.DataScope {
	if s, exists := c.Get("data_scope"); exists {
		if scope, ok := s.(*models.DataScope); ok {
			return scope
		}
	}
	return nil
}

// Create godoc
// @Summary      Create a prescription for an encounter
// @Description  Doctor writes medicines for an encounter. Status starts at PRESCRIBED.
// @Tags         prescriptions
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Encounter ID"
// @Param        request body CreatePrescriptionRequest true "Prescription"
// @Success      201 {object} utils.APIResponse{data=PrescriptionResponse}
// @Router       /encounters/{id}/prescriptions [post]
func (h *Handler) Create(c *gin.Context) {
	encounterID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid encounter id")
		return
	}

	var req CreatePrescriptionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}

	userIDStr, _ := c.Get("user_id")
	userID, err := uuid.Parse(userIDStr.(string))
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}

	prescription, err := h.service.Create(encounterID, req, userID, scopeFromContext(c))
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "encounter or doctor record not found")
			return
		}
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusCreated, "prescription created", toResponse(prescription))
	if h.audit != nil {
		_ = h.audit.Log(c, "prescription.create", "prescription", prescription.ID.String())
	}
}

// GetByEncounter godoc
// @Summary      Get the prescription for an encounter
// @Tags         prescriptions
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Encounter ID"
// @Success      200 {object} utils.APIResponse{data=PrescriptionResponse}
// @Failure      404 {object} utils.APIResponse
// @Router       /encounters/{id}/prescriptions [get]
func (h *Handler) GetByEncounter(c *gin.Context) {
	encounterID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid encounter id")
		return
	}
	prescription, err := h.service.GetByEncounterID(encounterID, scopeFromContext(c))
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "no prescription found for this encounter")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch prescription")
		return
	}
	utils.Success(c, http.StatusOK, "prescription fetched", toResponse(prescription))
}

// Get godoc
// @Summary      Get a prescription by id
// @Tags         prescriptions
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Prescription ID"
// @Success      200 {object} utils.APIResponse{data=PrescriptionResponse}
// @Failure      404 {object} utils.APIResponse
// @Router       /prescriptions/{id} [get]
func (h *Handler) Get(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid prescription id")
		return
	}
	prescription, err := h.service.GetByID(id, scopeFromContext(c))
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "prescription not found")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch prescription")
		return
	}
	utils.Success(c, http.StatusOK, "prescription fetched", toResponse(prescription))
}

// List godoc
// @Summary      List prescriptions for the pharmacy dispensing queue
// @Description  Returns the latest prescriptions optionally filtered by a
//
//	free-text search (patient name or UHID) and status.
//
// @Tags         prescriptions
// @Produce      json
// @Security     BearerAuth
// @Param        search query string false "Patient name or UHID"
// @Param        status query string false "PRESCRIBED / VERIFIED / PARTIALLY_DISPENSED / DISPENSED / CANCELLED"
// @Param        patient_id query string false "Filter by patient ID"
// @Success      200 {object} utils.APIResponse{data=[]PrescriptionListItem}
// @Router       /prescriptions [get]
func (h *Handler) List(c *gin.Context) {
	status := c.Query("status")
	if status != "" && !models.IsValidPrescriptionStatus(status) {
		utils.Fail(c, http.StatusBadRequest, "invalid status filter")
		return
	}
	list, err := h.service.List(ListInput{
		Search:    strings.TrimSpace(c.Query("search")),
		Status:    status,
		PatientID: strings.TrimSpace(c.Query("patient_id")),
	}, scopeFromContext(c))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch prescriptions")
		return
	}
	resp := make([]PrescriptionListItem, 0, len(list))
	for i := range list {
		resp = append(resp, toListItem(&list[i]))
	}
	utils.Success(c, http.StatusOK, "prescriptions fetched", resp)
}

// Print godoc
// @Summary      Render a prescription as a printable HTML slip
// @Description  Returns a browser-printable HTML page with patient/doctor
//
//	details, medicine table and signature areas.
//
// @Tags         prescriptions
// @Produce      html
// @Security     BearerAuth
// @Param        id path string true "Prescription ID"
// @Success      200 {string} string "HTML document"
// @Failure      404 {object} utils.APIResponse
// @Router       /prescriptions/{id}/print [get]
func (h *Handler) Print(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid prescription id")
		return
	}

	p, err := h.service.GetByIDForPrint(id, scopeFromContext(c))
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "prescription not found")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch prescription")
		return
	}

	c.Header("Content-Type", "text/html; charset=utf-8")
	c.String(http.StatusOK, renderPrescriptionHTML(p))
	if h.audit != nil {
		_ = h.audit.Log(c, "prescription.print", "prescription", id.String())
	}
}

// RenderHTML builds the printable HTML slip for a prescription. It is exported
// so the patient portal (and any other module) can reuse the same layout.
func RenderHTML(p *models.Prescription) string {
	return renderPrescriptionHTML(p)
}

// renderPrescriptionHTML builds the printable HTML slip for a prescription.
func renderPrescriptionHTML(p *models.Prescription) string {
	enc := p.Encounter
	patient := enc.Patient
	department := enc.Department
	doctor := p.Doctor
	doctorUser := doctor.User

	dateStr := time.Now().Format("02 Jan 2006")
	if !p.CreatedAt.IsZero() {
		dateStr = p.CreatedAt.Format("02 Jan 2006")
	}

	docName := doctorUser.FullName
	if docName == "" {
		docName = "Ayurvedic Physician"
	}
	if !strings.HasPrefix(strings.ToLower(docName), "dr") {
		docName = "Dr. " + docName
	}

	var rows strings.Builder
	for idx, it := range p.Items {
		freqDur := strings.TrimSpace(it.Frequency + " " + it.Duration)
		if freqDur == "" {
			freqDur = "—"
		}
		route := it.Route
		if route == "" {
			route = "Oral"
		}
		anupana := it.Anupana
		if it.Instructions != "" {
			if anupana != "" {
				anupana += " (" + it.Instructions + ")"
			} else {
				anupana = it.Instructions
			}
		}
		if anupana == "" {
			anupana = "—"
		}

		bgClass := ""
		if idx%2 == 1 {
			bgClass = ` style="background-color:#f8fafc;"`
		}

		fmt.Fprintf(&rows, `<tr%s>
			<td style="text-align:center;font-weight:600;color:#64748b;">%d</td>
			<td><strong style="color:#0f172a;font-size:13px;">%s</strong></td>
			<td style="color:#334155;">%s</td>
			<td style="text-align:center;color:#0f766e;font-weight:600;">%s</td>
			<td style="text-align:center;color:#334155;">%s</td>
			<td style="text-align:center;color:#64748b;font-size:11px;">%s</td>
			<td style="text-align:center;font-weight:700;color:#0f172a;font-size:13px;">%d</td>
			<td style="color:#475569;font-size:11px;">%s</td>
		</tr>`,
			bgClass,
			idx+1,
			htmlEscape(it.Medicine),
			htmlEscape(it.Formulation),
			htmlEscape(it.Dose),
			htmlEscape(freqDur),
			htmlEscape(route),
			it.Quantity,
			htmlEscape(anupana),
		)
	}

	notesBlock := ""
	if strings.TrimSpace(p.Notes) != "" {
		notesBlock = fmt.Sprintf(`
		<div style="margin-top:16px;padding:12px 14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;">
			<div style="font-weight:700;font-size:12px;color:#166534;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px;">
				Advice &amp; Pathya / Apathya (पथ्य / अपथ्य एवं आहार-विहार निर्देश):
			</div>
			<div style="font-size:12px;color:#1e293b;line-height:1.5;white-space:pre-wrap;">%s</div>
		</div>`, htmlEscape(p.Notes))
	}

	statusColor := "#047857"
	statusBg := "#ecfdf5"
	statusBorder := "#a7f3d0"
	if p.Status == "CANCELLED" {
		statusColor = "#b91c1c"
		statusBg = "#fef2f2"
		statusBorder = "#fecaca"
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Prescription - %s</title>
<style>
  @page {
    size: A4 portrait;
    margin: 12mm 15mm;
  }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #0f172a;
    background: #fff;
    margin: 0;
    padding: 24px 32px;
    font-size: 12px;
    line-height: 1.45;
  }
  .doc-wrapper {
    width: 100%%;
    max-width: 100%%;
    margin: 0;
    padding: 0;
  }
  /* Letterhead Header */
  .letterhead {
    border-bottom: 2.5px solid #0f766e;
    padding-bottom: 12px;
    margin-bottom: 14px;
    position: relative;
    text-align: center;
  }
  .hosp-title {
    font-size: 22px;
    font-weight: 800;
    color: #065f46;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    margin: 0 0 4px 0;
  }
  .hosp-sub {
    font-size: 11px;
    color: #475569;
    font-weight: 500;
    margin-bottom: 8px;
  }
  .doc-badge-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid #e2e8f0;
    padding-top: 8px;
    margin-top: 6px;
  }
  .doc-badge {
    display: inline-block;
    background: #0f766e;
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    padding: 4px 14px;
    border-radius: 3px;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }
  .status-pill {
    display: inline-block;
    padding: 4px 12px;
    border-radius: 3px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.5px;
    background: %s;
    color: %s;
    border: 1px solid %s;
  }

  /* Patient & Consultation Meta Box (Full width, no card bubble) */
  .meta-section {
    width: 100%%;
    border-top: 1px solid #cbd5e1;
    border-bottom: 1.5px solid #0f766e;
    padding: 8px 0;
    margin-bottom: 16px;
  }
  .meta-grid {
    width: 100%%;
    border-collapse: collapse;
  }
  .meta-grid td {
    padding: 4px 6px;
    font-size: 12px;
    vertical-align: top;
  }
  .meta-lbl {
    width: 115px;
    color: #64748b;
    font-weight: 600;
    font-size: 11px;
    text-transform: uppercase;
  }
  .meta-val {
    color: #0f172a;
    font-weight: 600;
  }
  .uhid-tag {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    background: #e2e8f0;
    padding: 2px 6px;
    border-radius: 4px;
    font-weight: 700;
    color: #0f766e;
    font-size: 11px;
  }

  /* Rx Symbol Heading */
  .rx-heading {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .rx-symbol {
    font-size: 26px;
    font-weight: 900;
    font-family: "Times New Roman", Times, serif;
    color: #0f766e;
    line-height: 1;
  }
  .rx-label {
    font-size: 12px;
    font-weight: 700;
    color: #334155;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  /* Medicines Table */
  table.med-table {
    width: 100%%;
    border-collapse: collapse;
    margin-top: 4px;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    overflow: hidden;
  }
  table.med-table th {
    background: #0f766e;
    color: #ffffff;
    font-size: 11px;
    font-weight: 700;
    padding: 7px 8px;
    text-align: left;
    text-transform: uppercase;
    letter-spacing: 0.3px;
    border-right: 1px solid rgba(255,255,255,0.15);
  }
  table.med-table td {
    padding: 7px 8px;
    border-bottom: 1px solid #e2e8f0;
    border-right: 1px solid #e2e8f0;
    font-size: 11.5px;
    vertical-align: middle;
  }
  table.med-table tr:last-child td {
    border-bottom: none;
  }

  /* Doctor Signature Section */
  .sig-section {
    margin-top: 35px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    padding: 0 10px;
  }
  .instructions-note {
    font-size: 11px;
    color: #64748b;
    max-width: 440px;
    line-height: 1.4;
  }
  .sig-box {
    text-align: center;
    width: 220px;
  }
  .sig-line {
    border-top: 1.5px solid #0f172a;
    padding-top: 5px;
    font-weight: 700;
    color: #0f172a;
    font-size: 12px;
  }
  .sig-doc-name {
    font-size: 11.5px;
    font-weight: 700;
    color: #0f766e;
    margin-top: 2px;
  }
  .sig-doc-dept {
    font-size: 10.5px;
    color: #64748b;
  }

  /* Footer */
  .doc-footer {
    margin-top: 30px;
    border-top: 1px solid #cbd5e1;
    padding-top: 10px;
    text-align: center;
  }
  .motto {
    font-size: 12px;
    font-weight: 600;
    color: #065f46;
    letter-spacing: 0.5px;
    margin-bottom: 4px;
  }
  .foot-sub {
    font-size: 10.5px;
    color: #94a3b8;
  }

  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .doc-wrapper { padding: 0; max-width: 100%%; }
  }
</style>
</head>
<body>
  <div class="doc-wrapper">
    <!-- Header -->
    <div class="letterhead">
      <div class="hosp-title">Maitri Ayurvedic Medical College &amp; Hospital</div>
      <div class="hosp-sub">Anjora, G.E. Road, Durg, Chhattisgarh — 491001 &nbsp;·&nbsp; Phone: +91 788 2623456 &nbsp;·&nbsp; Emergency: 108</div>
      <div class="doc-badge-row">
        <span class="doc-badge">Medical Prescription (चिकित्सा परामर्श)</span>
        <span class="status-pill">Status: %s</span>
      </div>
    </div>

    <!-- Patient Meta Box -->
    <div class="meta-section">
      <table class="meta-grid">
        <tr>
          <td class="meta-lbl">Patient Name</td>
          <td class="meta-val" style="font-size:13px;color:#0f766e;">%s</td>
          <td class="meta-lbl">Date &amp; Time</td>
          <td class="meta-val">%s</td>
        </tr>
        <tr>
          <td class="meta-lbl">UHID</td>
          <td><span class="uhid-tag">%s</span></td>
          <td class="meta-lbl">Department</td>
          <td class="meta-val">%s</td>
        </tr>
        <tr>
          <td class="meta-lbl">Age / Gender</td>
          <td class="meta-val">%d Yrs &nbsp;/&nbsp; %s</td>
          <td class="meta-lbl">Consultant Doctor</td>
          <td class="meta-val">%s</td>
        </tr>
        <tr>
          <td class="meta-lbl">Prescription ID</td>
          <td class="meta-val" style="font-family:monospace;font-size:11px;color:#64748b;">%s</td>
          <td class="meta-lbl">Qualification</td>
          <td class="meta-val" style="color:#64748b;">%s</td>
        </tr>
      </table>
    </div>

    <!-- Rx Symbol & Table -->
    <div class="rx-heading">
      <span class="rx-symbol">&#8478;</span>
      <span class="rx-label">Prescribed Medicines &amp; Regimen (निर्धारित औषधियां)</span>
    </div>

    <table class="med-table">
      <thead>
        <tr>
          <th style="width:34px;text-align:center;">#</th>
          <th>Medicine Name</th>
          <th>Formulation</th>
          <th style="text-align:center;">Dose</th>
          <th style="text-align:center;">Frequency &amp; Duration</th>
          <th style="text-align:center;">Route</th>
          <th style="width:48px;text-align:center;">Qty</th>
          <th>Anupana &amp; Instructions</th>
        </tr>
      </thead>
      <tbody>
        %s
      </tbody>
    </table>

    <!-- Notes & Pathya / Apathya -->
    %s

    <!-- Signatures -->
    <div class="sig-section">
      <div class="instructions-note">
        <strong>Important Instructions:</strong><br>
        1. Take Ayurvedic medicines strictly as directed with the specified Anupana (Warm water / Milk / Honey).<br>
        2. In case of any adverse symptoms, please contact the OPD helpline or visit immediately.
      </div>
      <div class="sig-box">
        <div style="height:40px;"></div>
        <div class="sig-line">Doctor&rsquo;s Signature / Seal</div>
        <div class="sig-doc-name">%s</div>
        <div class="sig-doc-dept">%s · %s</div>
      </div>
    </div>

    <!-- Footer -->
    <div class="doc-footer">
      <div class="motto">&#x0965; सर्वे भवन्तु सुखिनः सर्वे सन्तु निरामयाः &#x0965;</div>
      <div class="foot-sub">This is a verified digital prescription generated on %s &nbsp;·&nbsp; Maitri Ayurvedic Medical College &amp; Hospital</div>
    </div>
  </div>
</body>
</html>`,
		htmlEscape(patient.FullName),
		statusBg, statusColor, statusBorder,
		htmlEscape(p.Status),
		htmlEscape(patient.FullName),
		dateStr,
		htmlEscape(patient.UHID),
		htmlEscape(department.Name),
		patient.Age,
		htmlEscape(patient.Gender),
		htmlEscape(docName),
		htmlEscape(p.ID.String()[:8]),
		htmlEscape(doctor.Qualification),
		rows.String(),
		notesBlock,
		htmlEscape(docName),
		htmlEscape(department.Name),
		htmlEscape(doctor.Qualification),
		time.Now().Format("02 Jan 2006, 15:04"),
	)
}

// htmlEscape escapes characters for safe embedding into HTML.
func htmlEscape(s string) string {
	r := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&#34;", "'", "&#39;")
	return r.Replace(s)
}

// Verify godoc
// @Summary      Verify a prescription
// @Description  PRESCRIBED → VERIFIED. Repeated calls are idempotent.
// @Tags         prescriptions
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Prescription ID"
// @Success      200 {object} utils.APIResponse{data=PrescriptionActionResponse}
// @Failure      409 {object} utils.APIResponse
// @Router       /prescriptions/{id}/verify [post]
func (h *Handler) Verify(c *gin.Context) {
	id, userID, ok := h.actionIdentity(c)
	if !ok {
		return
	}
	prescription, duplicate, err := h.service.Verify(id, userID, scopeFromContext(c))
	if err != nil {
		h.failTransition(c, err)
		return
	}
	msg := "prescription verified"
	if duplicate {
		msg = "prescription already verified"
	}
	utils.Success(c, http.StatusOK, msg, PrescriptionActionResponse{
		Prescription: toResponse(prescription),
		Duplicate:    duplicate,
	})
	if !duplicate && h.audit != nil {
		_ = h.audit.Log(c, "prescription.verify", "prescription", id.String())
	}
}

// Cancel godoc
// @Summary      Cancel a prescription
// @Description  PRESCRIBED/VERIFIED/PARTIALLY_DISPENSED → CANCELLED with a
//
//	mandatory reason. Dispensed quantities and pharmacy bills are
//	not reverted; use the medicine-return workflow for that.
//
// @Tags         prescriptions
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Prescription ID"
// @Param        request body CancelPrescriptionRequest true "Cancellation reason"
// @Success      200 {object} utils.APIResponse{data=PrescriptionActionResponse}
// @Failure      409 {object} utils.APIResponse
// @Router       /prescriptions/{id}/cancel [post]
func (h *Handler) Cancel(c *gin.Context) {
	id, userID, ok := h.actionIdentity(c)
	if !ok {
		return
	}
	var req CancelPrescriptionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "a cancellation reason of at least 3 characters is required")
		return
	}
	prescription, duplicate, err := h.service.Cancel(id, userID, req.Reason, scopeFromContext(c))
	if err != nil {
		h.failTransition(c, err)
		return
	}
	msg := "prescription cancelled"
	if duplicate {
		msg = "prescription already cancelled"
	}
	utils.Success(c, http.StatusOK, msg, PrescriptionActionResponse{
		Prescription: toResponse(prescription),
		Duplicate:    duplicate,
	})
	if !duplicate && h.audit != nil {
		_ = h.audit.Log(c, "prescription.cancel", "prescription", id.String())
	}
}

// History godoc
// @Summary      Prescription status history
// @Description  Immutable transition trail (who, when, from/to, reason).
// @Tags         prescriptions
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Prescription ID"
// @Success      200 {object} utils.APIResponse{data=[]PrescriptionStatusEvent}
// @Router       /prescriptions/{id}/history [get]
func (h *Handler) History(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid prescription id")
		return
	}
	history, err := h.service.StatusHistory(id, scopeFromContext(c))
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "prescription not found")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch prescription history")
		return
	}
	utils.Success(c, http.StatusOK, "prescription history fetched", toStatusEvents(history))
}

// actionIdentity parses the prescription id and the acting user for the
// verify/cancel endpoints.
func (h *Handler) actionIdentity(c *gin.Context) (uuid.UUID, uuid.UUID, bool) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid prescription id")
		return uuid.Nil, uuid.Nil, false
	}
	userID, err := uuid.Parse(c.GetString("user_id"))
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return uuid.Nil, uuid.Nil, false
	}
	return id, userID, true
}

// failTransition maps lifecycle errors onto HTTP status codes.
func (h *Handler) failTransition(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		utils.Fail(c, http.StatusNotFound, "prescription not found")
	case errors.Is(err, ErrCancellationReasonRequired):
		utils.Fail(c, http.StatusBadRequest, "a cancellation reason of at least 3 characters is required")
	case errors.Is(err, ErrFullyDispensed):
		utils.Fail(c, http.StatusConflict, "a fully dispensed prescription cannot be cancelled")
	case errors.Is(err, ErrInvalidTransition):
		utils.Fail(c, http.StatusConflict, err.Error())
	default:
		utils.Fail(c, http.StatusInternalServerError, "failed to update prescription status")
	}
}

// UpdateStatus is kept for backwards compatibility; its route has been
// disabled so lifecycle changes always pass through the state machine.
//
// Deprecated: use Verify, Cancel and the dispensing workflow.
// UpdateStatus godoc
// @Summary      Update prescription status (disabled)
// @Description  Deprecated: status changes are managed by verify/cancel/dispensing.
// @Tags         prescriptions
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Prescription ID"
// @Param        request body UpdatePrescriptionStatusRequest true "New status"
// @Success      200 {object} utils.APIResponse{data=PrescriptionResponse}
// @Router       /prescriptions/{id}/status [patch]
func (h *Handler) UpdateStatus(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid prescription id")
		return
	}

	var req UpdatePrescriptionStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}

	prescription, err := h.service.UpdateStatus(id, req.Status, scopeFromContext(c))
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "prescription not found")
			return
		}
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "prescription status updated", toResponse(prescription))
	if h.audit != nil {
		_ = h.audit.Log(c, "prescription.update_status", "prescription", id.String())
	}
}
