package ipdmed

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/ahms/backend/internal/audit"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
	"github.com/ahms/backend/internal/websocket"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

const (
	rxDocUploadDir = "ipd_rx_docs"
	rxDocMaxBytes  = 10 << 20 // 10 MB
)

var rxDocMimeExt = map[string]string{
	"image/jpeg":      ".jpg",
	"image/png":       ".png",
	"image/webp":      ".webp",
	"application/pdf": ".pdf",
}

// Handler wires HTTP requests to the IPD medication Service.
type Handler struct {
	service   Service
	audit     *audit.Recorder
	wsHub     *websocket.Hub
	uploadDir string
}

// NewHandler builds a Handler.
func NewHandler(service Service) *Handler {
	return &Handler{service: service}
}

// SetAuditRecorder attaches the audit recorder used to log data changes.
func (h *Handler) SetAuditRecorder(r *audit.Recorder) { h.audit = r }

// SetWebSocketHub attaches the realtime hub used to push live notifications.
func (h *Handler) SetWebSocketHub(hub *websocket.Hub) { h.wsHub = hub }

// SetUploadDir sets the base directory used to persist uploaded prescriptions.
func (h *Handler) SetUploadDir(dir string) { h.uploadDir = dir }

func currentUserID(c *gin.Context) (uuid.UUID, error) {
	raw, _ := c.Get("user_id")
	return uuid.Parse(raw.(string))
}

func scopeFromContext(c *gin.Context) *models.DataScope {
	raw, ok := c.Get("data_scope")
	if !ok {
		return nil
	}
	scope, ok := raw.(*models.DataScope)
	if !ok {
		return nil
	}
	return scope
}

func invalidParam(c *gin.Context) {
	utils.Fail(c, http.StatusBadRequest, "invalid id parameter")
}

func serverErr(c *gin.Context, msg string, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		utils.Fail(c, http.StatusNotFound, "record not found")
	case errors.Is(err, ErrInvalidState):
		utils.Fail(c, http.StatusConflict, "invalid state transition for this record")
	case errors.Is(err, ErrInvalidInput):
		utils.Fail(c, http.StatusBadRequest, "invalid request payload")
	case errors.Is(err, ErrDuplicateDose):
		utils.Fail(c, http.StatusConflict, "this scheduled dose has already been recorded")
	case errors.Is(err, ErrAdministrationExceedsIssued):
		utils.Fail(c, http.StatusConflict, "administration exceeds the quantity issued for this order")
	default:
		utils.Fail(c, http.StatusInternalServerError, msg)
	}
}

func (h *Handler) logAudit(c *gin.Context, action, entityType, entityID string) {
	if h.audit != nil {
		_ = h.audit.Log(c, action, entityType, entityID)
	}
}

// broadcastMedication pushes a medication lifecycle event to staff sessions.
func (h *Handler) broadcastMedication(eventType string, admissionID, patientID uuid.UUID, orderID string, status string) {
	if h.wsHub == nil {
		return
	}
	payload := map[string]interface{}{
		"type":         eventType,
		"admission_id": admissionID.String(),
		"patient_id":   patientID.String(),
		"order_id":     orderID,
		"status":       status,
	}
	if b, err := json.Marshal(payload); err == nil {
		h.wsHub.Broadcast(b)
	}
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

// CreateOrder godoc
// @Summary      Create an IPD medication order (pending verification)
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Admission ID"
// @Success      201 {object} utils.APIResponse{data=MedicationOrderResponse}
// @Router       /ipd/admissions/{id}/medication-orders [post]
func (h *Handler) CreateOrder(c *gin.Context) {
	var req MedicationOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, err := currentUserID(c)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	o, err := h.service.CreateOrder(c.Param("id"), req, userID, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to create medication order", err)
		return
	}
	utils.Success(c, http.StatusCreated, "medication order created", toOrderResponse(o))
	h.logAudit(c, "ipd.med_order.create", "ipd_medication_order", o.ID.String())
	h.broadcastMedication("IPD_MED_ORDER_CREATED", o.AdmissionID, o.PatientID, o.ID.String(), o.Status)
}

// ListOrders godoc
// @Summary      List medication orders for an admission
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Admission ID"
// @Router       /ipd/admissions/{id}/medication-orders [get]
func (h *Handler) ListOrders(c *gin.Context) {
	list, err := h.service.ListOrders(c.Param("id"), scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to fetch medication orders", err)
		return
	}
	resp := make([]MedicationOrderResponse, 0, len(list))
	for i := range list {
		resp = append(resp, toOrderResponse(&list[i]))
	}
	utils.Success(c, http.StatusOK, "medication orders fetched", resp)
}

// GetOrder godoc
// @Summary      Get one medication order
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Order ID"
// @Router       /ipd/medication-orders/{id} [get]
func (h *Handler) GetOrder(c *gin.Context) {
	o, err := h.service.GetOrder(c.Param("id"), scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to fetch medication order", err)
		return
	}
	utils.Success(c, http.StatusOK, "medication order fetched", toOrderResponse(o))
}

// ModifyOrder godoc
// @Summary      Modify an order (active orders are versioned)
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Order ID"
// @Router       /ipd/medication-orders/{id} [put]
func (h *Handler) ModifyOrder(c *gin.Context) {
	var req MedicationOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, err := currentUserID(c)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	o, err := h.service.ModifyOrder(c.Param("id"), req, userID, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to modify medication order", err)
		return
	}
	utils.Success(c, http.StatusOK, "medication order updated", toOrderResponse(o))
	h.logAudit(c, "ipd.med_order.modify", "ipd_medication_order", o.ID.String())
	h.broadcastMedication("IPD_MED_ORDER_UPDATED", o.AdmissionID, o.PatientID, o.ID.String(), o.Status)
}

// VerifyOrder godoc
// @Summary      Verify/sign off a medication order (clinical authorization)
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Order ID"
// @Router       /ipd/medication-orders/{id}/verify [post]
func (h *Handler) VerifyOrder(c *gin.Context) {
	userID, err := currentUserID(c)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	o, err := h.service.VerifyOrder(c.Param("id"), userID, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to verify medication order", err)
		return
	}
	utils.Success(c, http.StatusOK, "medication order verified", toOrderResponse(o))
	h.logAudit(c, "ipd.med_order.verify", "ipd_medication_order", o.ID.String())
	h.broadcastMedication("IPD_MED_ORDER_VERIFIED", o.AdmissionID, o.PatientID, o.ID.String(), o.Status)
}

// DiscontinueOrder godoc
// @Summary      Discontinue an active medication order
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Order ID"
// @Router       /ipd/medication-orders/{id}/discontinue [post]
func (h *Handler) DiscontinueOrder(c *gin.Context) {
	var req DiscontinueRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, err := currentUserID(c)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	o, err := h.service.DiscontinueOrder(c.Param("id"), req, userID, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to discontinue medication order", err)
		return
	}
	utils.Success(c, http.StatusOK, "medication order discontinued", toOrderResponse(o))
	h.logAudit(c, "ipd.med_order.discontinue", "ipd_medication_order", o.ID.String())
	h.broadcastMedication("IPD_MED_ORDER_DISCONTINUED", o.AdmissionID, o.PatientID, o.ID.String(), o.Status)
}

// CancelOrder godoc
// @Summary      Cancel a pending medication order
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Order ID"
// @Router       /ipd/medication-orders/{id}/cancel [post]
func (h *Handler) CancelOrder(c *gin.Context) {
	var req CancelRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, err := currentUserID(c)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	o, err := h.service.CancelOrder(c.Param("id"), req, userID, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to cancel medication order", err)
		return
	}
	utils.Success(c, http.StatusOK, "medication order cancelled", toOrderResponse(o))
	h.logAudit(c, "ipd.med_order.cancel", "ipd_medication_order", o.ID.String())
}

// GetOrderHistory godoc
// @Summary      Get an order's version and administration history
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Order ID"
// @Router       /ipd/medication-orders/{id}/history [get]
func (h *Handler) GetOrderHistory(c *gin.Context) {
	hist, err := h.service.GetOrderHistory(c.Param("id"), scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to fetch medication order history", err)
		return
	}
	utils.Success(c, http.StatusOK, "medication order history fetched", hist)
}

// ---------------------------------------------------------------------------
// Nurse MAR
// ---------------------------------------------------------------------------

// RecordAdministration godoc
// @Summary      Record a medication administration (MAR)
// @Tags         ipd-medication
// @Security     BearerAuth
// @Success      201 {object} utils.APIResponse{data=MARAdministrationResponse}
// @Router       /ipd/medication-administrations [post]
func (h *Handler) RecordAdministration(c *gin.Context) {
	var req MARRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, err := currentUserID(c)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	a, err := h.service.RecordAdministration(req, userID, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to record administration", err)
		return
	}
	utils.Success(c, http.StatusCreated, "administration recorded", toMARResponse(a))
	h.logAudit(c, "ipd.mar.record", "ipd_medication_administration", a.ID.String())
	h.broadcastMedication("IPD_MED_ADMINISTERED", a.AdmissionID, a.PatientID, a.OrderID.String(), a.Status)
}

// GetMedicationChart godoc
// @Summary      Get the nurse medication chart for an admission on a date
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Admission ID"
// @Param        date query string true "Chart date (YYYY-MM-DD)"
// @Router       /ipd/admissions/{id}/medication-chart [get]
func (h *Handler) GetMedicationChart(c *gin.Context) {
	date := c.Query("date")
	if date == "" {
		date = time.Now().Format("2006-01-02")
	}
	chart, err := h.service.GetMedicationChart(c.Param("id"), date, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to fetch medication chart", err)
		return
	}
	utils.Success(c, http.StatusOK, "medication chart fetched", chart)
}

// GetMedicationHistory godoc
// @Summary      Get all administration events for an admission
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Admission ID"
// @Router       /ipd/admissions/{id}/medication-history [get]
func (h *Handler) GetMedicationHistory(c *gin.Context) {
	list, err := h.service.GetMedicationHistory(c.Param("id"), scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to fetch medication history", err)
		return
	}
	utils.Success(c, http.StatusOK, "medication history fetched", list)
}

// ---------------------------------------------------------------------------
// Handwritten prescription documents
// ---------------------------------------------------------------------------

// UploadDocument godoc
// @Summary      Upload a handwritten prescription for an admission
// @Tags         ipd-medication
// @Accept       multipart/form-data
// @Security     BearerAuth
// @Param        id path string true "Admission ID"
// @Router       /ipd/admissions/{id}/prescription-documents [post]
func (h *Handler) UploadDocument(c *gin.Context) {
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "file field 'file' required")
		return
	}
	defer file.Close()

	buf, err := io.ReadAll(io.LimitReader(file, rxDocMaxBytes+1))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "failed to read file")
		return
	}
	if int64(len(buf)) > rxDocMaxBytes {
		utils.Fail(c, http.StatusRequestEntityTooLarge, "file exceeds 10 MB limit")
		return
	}
	if len(buf) == 0 {
		utils.Fail(c, http.StatusBadRequest, "empty file")
		return
	}
	contentType := http.DetectContentType(buf)
	ext, ok := rxDocMimeExt[contentType]
	if !ok {
		utils.Fail(c, http.StatusBadRequest, "only JPG, PNG, WEBP, or PDF files are allowed")
		return
	}

	subdir := filepath.Join(h.uploadDir, rxDocUploadDir)
	if err := os.MkdirAll(subdir, 0o750); err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to prepare upload directory")
		return
	}
	name := uuid.NewString() + ext
	path := filepath.Join(subdir, name)
	if err := os.WriteFile(path, buf, 0o640); err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to store file")
		return
	}

	userID, err := currentUserID(c)
	if err != nil {
		os.Remove(path)
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}

	meta := DocumentUpload{
		FileName: header.Filename,
		FilePath: "/uploads/" + rxDocUploadDir + "/" + name,
		FileType: contentType,
		FileSize: int64(len(buf)),
		DocType:  c.PostForm("doc_type"),
		Notes:    c.PostForm("notes"),
	}
	d, err := h.service.UploadDocument(c.Param("id"), meta, userID, scopeFromContext(c))
	if err != nil {
		os.Remove(path)
		serverErr(c, "failed to record prescription document", err)
		return
	}
	utils.Success(c, http.StatusCreated, "prescription uploaded", toDocumentResponse(d))
	h.logAudit(c, "ipd.rx_doc.upload", "ipd_prescription_document", d.ID.String())
}

// ListDocuments godoc
// @Summary      List prescription documents for an admission
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Admission ID"
// @Router       /ipd/admissions/{id}/prescription-documents [get]
func (h *Handler) ListDocuments(c *gin.Context) {
	list, err := h.service.ListDocuments(c.Param("id"), scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to fetch prescription documents", err)
		return
	}
	resp := make([]PrescriptionDocumentResponse, 0, len(list))
	for i := range list {
		resp = append(resp, toDocumentResponse(&list[i]))
	}
	utils.Success(c, http.StatusOK, "prescription documents fetched", resp)
}

// DownloadDocument godoc
// @Summary      Download a prescription document (authorized stream)
// @Tags         ipd-medication
// @Produce      application/octet-stream
// @Security     BearerAuth
// @Param        id path string true "Admission ID"
// @Param        docId path string true "Document ID"
// @Router       /ipd/admissions/{id}/prescription-documents/{docId} [get]
func (h *Handler) DownloadDocument(c *gin.Context) {
	docID, err := uuid.Parse(c.Param("docId"))
	if err != nil {
		invalidParam(c)
		return
	}
	d, err := h.service.GetDocument(docID.String(), scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to fetch prescription document", err)
		return
	}
	full := filepath.Join(h.uploadDir, rxDocUploadDir, filepath.Base(d.FilePath))
	c.FileAttachment(full, d.FileName)
}

// TranscribeDocument godoc
// @Summary      Mark a handwritten prescription as transcribed
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Document ID"
// @Router       /ipd/prescription-documents/{id}/transcribe [post]
func (h *Handler) TranscribeDocument(c *gin.Context) {
	var req TranscribeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, err := currentUserID(c)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	d, err := h.service.TranscribeDocument(c.Param("id"), req, userID, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to transcribe document", err)
		return
	}
	utils.Success(c, http.StatusOK, "document transcribed", toDocumentResponse(d))
	h.logAudit(c, "ipd.rx_doc.transcribe", "ipd_prescription_document", d.ID.String())
}

// VerifyDocument godoc
// @Summary      Verify/sign off a handwritten prescription
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Document ID"
// @Router       /ipd/prescription-documents/{id}/verify [post]
func (h *Handler) VerifyDocument(c *gin.Context) {
	userID, err := currentUserID(c)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	d, err := h.service.VerifyDocument(c.Param("id"), userID, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to verify document", err)
		return
	}
	utils.Success(c, http.StatusOK, "document verified", toDocumentResponse(d))
	h.logAudit(c, "ipd.rx_doc.verify", "ipd_prescription_document", d.ID.String())
}

// ClarifyDocument godoc
// @Summary      Request clarification on an unclear handwritten prescription
// @Tags         ipd-medication
// @Security     BearerAuth
// @Param        id path string true "Document ID"
// @Router       /ipd/prescription-documents/{id}/clarify [post]
func (h *Handler) ClarifyDocument(c *gin.Context) {
	var req ClarifyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, err := currentUserID(c)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	d, err := h.service.ClarifyDocument(c.Param("id"), req, userID, scopeFromContext(c))
	if err != nil {
		serverErr(c, "failed to request clarification", err)
		return
	}
	utils.Success(c, http.StatusOK, "clarification requested", toDocumentResponse(d))
	h.logAudit(c, "ipd.rx_doc.clarify", "ipd_prescription_document", d.ID.String())
}
