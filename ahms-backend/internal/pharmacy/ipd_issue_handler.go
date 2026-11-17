package pharmacy

import (
	"errors"
	"net/http"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// ListIPDOrders godoc
// @Summary      List verified IPD medication orders for the pharmacy
// @Tags         pharmacy-ipd
// @Produce      json
// @Security     BearerAuth
// @Param        status query string false "Filter by order status"
// @Param        admission_id query string false "Filter by admission"
// @Param        q query string false "Search patient / UHID / admission no / medicine"
// @Success      200 {object} utils.APIResponse{data=[]IPDOrderView}
// @Router       /pharmacy/ipd-orders [get]
func (h *Handler) ListIPDOrders(c *gin.Context) {
	list, err := h.service.ListIPDOrders(c.Query("status"), c.Query("admission_id"), c.Query("q"))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch IPD orders")
		return
	}
	if list == nil {
		list = []IPDOrderView{}
	}
	utils.Success(c, http.StatusOK, "IPD orders fetched", list)
}

// IssueIPDOrder godoc
// @Summary      Issue medicines against a verified IPD order
// @Tags         pharmacy-ipd
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        request body IPDIssueRequest true "Issue details"
// @Success      201 {object} utils.APIResponse{data=IPDIssueResponse}
// @Router       /pharmacy/ipd-orders/issue [post]
func (h *Handler) IssueIPDOrder(c *gin.Context) {
	var req IPDIssueRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID := currentUserID(c)
	if userID == uuid.Nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	issue, duplicate, err := h.service.IssueIPDOrder(req, userID)
	if err != nil {
		ipdServerError(c, "failed to issue IPD medicines", err)
		return
	}
	status := http.StatusCreated
	if duplicate {
		status = http.StatusOK
	}
	utils.Success(c, status, "IPD medicines issued", toIPDIssueResponse(issue, duplicate))
	h.logAudit(c, "ipd.med_issue.create", "ipd_medication_issue", issue.ID.String())
}

// ListIPDIssues godoc
// @Summary      List IPD pharmacy issue history
// @Tags         pharmacy-ipd
// @Produce      json
// @Security     BearerAuth
// @Param        admission_id query string false "Filter by admission"
// @Param        order_id query string false "Filter by order"
// @Success      200 {object} utils.APIResponse{data=[]IPDIssueResponse}
// @Router       /pharmacy/ipd-issues [get]
func (h *Handler) ListIPDIssues(c *gin.Context) {
	list, err := h.service.ListIPDIssues(IPDIssueFilter{
		AdmissionID: c.Query("admission_id"),
		OrderID:     c.Query("order_id"),
		PatientID:   c.Query("patient_id"),
	})
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch IPD issues")
		return
	}
	resp := make([]IPDIssueResponse, 0, len(list))
	for i := range list {
		resp = append(resp, toIPDIssueResponse(&list[i], false))
	}
	utils.Success(c, http.StatusOK, "IPD issues fetched", resp)
}

// ReturnIPDIssue godoc
// @Summary      Return issued IPD medicines (restock + billing credit)
// @Tags         pharmacy-ipd
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Issue ID"
// @Param        request body IPDReturnRequest true "Return details"
// @Success      200 {object} utils.APIResponse{data=IPDReturnResponse}
// @Router       /pharmacy/ipd-issues/{id}/return [post]
func (h *Handler) ReturnIPDIssue(c *gin.Context) {
	var req IPDReturnRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID := currentUserID(c)
	if userID == uuid.Nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	ret, duplicate, err := h.service.ReturnIPDIssue(c.Param("id"), req, userID)
	if err != nil {
		ipdServerError(c, "failed to return IPD medicines", err)
		return
	}
	utils.Success(c, http.StatusOK, "IPD medicines returned", toIPDReturnResponse(ret, duplicate))
	h.logAudit(c, "ipd.med_return.create", "ipd_medication_return", ret.ID.String())
}

func (h *Handler) logAudit(c *gin.Context, action, entityType, entityID string) {
	if h.audit != nil {
		_ = h.audit.Log(c, action, entityType, entityID)
	}
}

func ipdServerError(c *gin.Context, msg string, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		utils.Fail(c, http.StatusNotFound, "record not found")
	case errors.Is(err, ErrInvalidState):
		utils.Fail(c, http.StatusConflict, "invalid state transition for this record")
	case errors.Is(err, ErrInvalidInput):
		utils.Fail(c, http.StatusBadRequest, "invalid request payload")
	case errors.Is(err, ErrOverDispense):
		utils.Fail(c, http.StatusConflict, "quantity exceeds the remaining authorized quantity")
	case errors.Is(err, ErrInsufficientStock):
		utils.Fail(c, http.StatusConflict, "insufficient stock for this medicine")
	case errors.Is(err, ErrNoMedicineLink):
		utils.Fail(c, http.StatusConflict, "order is not linked to a medicine in the master")
	default:
		utils.Fail(c, http.StatusInternalServerError, msg)
	}
}

// ---------------------------------------------------------------------------
// Response builders
// ---------------------------------------------------------------------------

func toIPDIssueResponse(issue *models.IPDMedicationIssue, duplicate bool) IPDIssueResponse {
	resp := IPDIssueResponse{
		IssueID:     issue.ID.String(),
		IssueNo:     issue.IssueNo,
		OrderID:     issue.OrderID.String(),
		AdmissionID: issue.AdmissionID.String(),
		PatientID:   issue.PatientID.String(),
		Status:      issue.Status,
		Duplicate:   duplicate,
		IssuedAt:    issue.IssuedAt.Format(time.RFC3339),
		Items:       make([]IPDIssueItemResponse, 0, len(issue.Items)),
	}
	if issue.IssuedBy.ID != uuid.Nil {
		resp.IssuedBy = issue.IssuedBy.FullName
	}
	for i := range issue.Items {
		it := &issue.Items[i]
		item := IPDIssueItemResponse{
			MedicineName: it.Medicine.Name,
			Qty:          it.Qty,
			UnitPrice:    it.UnitPrice,
			Amount:       it.Amount,
			TaxAmount:    it.TaxAmount,
			Allocations:  make([]IPDIssueAllocationResponse, 0, len(it.Allocations)),
		}
		for j := range it.Allocations {
			al := &it.Allocations[j]
			item.Allocations = append(item.Allocations, IPDIssueAllocationResponse{
				BatchNumber: al.BatchNumber,
				Qty:         al.Qty,
			})
		}
		resp.Qty += it.Qty
		resp.Amount = roundMoney(resp.Amount + it.Amount)
		resp.TaxAmount = roundMoney(resp.TaxAmount + it.TaxAmount)
	}
	if issue.Bill.ID != uuid.Nil {
		resp.Bill = &IPDIssueBillResponse{
			ID:            issue.Bill.ID.String(),
			BillNo:        issue.Bill.BillNo,
			TotalAmount:   issue.Bill.TotalAmount,
			TaxAmount:     issue.Bill.TaxAmount,
			NetAmount:     issue.Bill.NetAmount,
			PaidAmount:    issue.Bill.PaidAmount,
			DueAmount:     issue.Bill.DueAmount,
			PaymentStatus: issue.Bill.PaymentStatus,
		}
	}
	return resp
}

func toIPDReturnResponse(ret *models.IPDMedicationReturn, duplicate bool) IPDReturnResponse {
	resp := IPDReturnResponse{
		ReturnID:          ret.ID.String(),
		ReturnNo:          ret.ReturnNo,
		IssueID:           ret.IssueID.String(),
		Qty:               ret.Qty,
		Restockable:       ret.Restockable,
		RestockedQty:      ret.RestockedQty,
		NonRestockableQty: ret.NonRestockableQty,
		BillingAdjusted:   ret.BillingAdjusted,
		Reason:            ret.Reason,
		Duplicate:         duplicate,
	}
	if ret.Issue.ID != uuid.Nil && len(ret.Issue.Items) > 0 {
		resp.MedicineName = ret.Issue.Items[0].Medicine.Name
	}
	return resp
}
