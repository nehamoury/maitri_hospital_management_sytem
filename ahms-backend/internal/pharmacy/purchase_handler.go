package pharmacy

import (
	"errors"
	"net/http"

	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func currentUserID(c *gin.Context) uuid.UUID {
	raw, _ := c.Get("user_id")
	s, _ := raw.(string)
	id, _ := uuid.Parse(s)
	return id
}

// ---- Suppliers ----

func (h *Handler) CreateSupplier(c *gin.Context) {
	var req CreateSupplierRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	sup, err := h.service.CreateSupplier(req)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusCreated, "supplier created", toSupplierResponse(sup))
}

func (h *Handler) ListSuppliers(c *gin.Context) {
	list, err := h.service.ListSuppliers(c.Query("search"))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch suppliers")
		return
	}
	resp := make([]SupplierResponse, 0, len(list))
	for i := range list {
		resp = append(resp, toSupplierResponse(&list[i]))
	}
	utils.Success(c, http.StatusOK, "suppliers fetched", resp)
}

func (h *Handler) GetSupplier(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid supplier id")
		return
	}
	sup, err := h.service.GetSupplier(id)
	if err != nil {
		if errors.Is(err, ErrSupplierNotFound) {
			utils.Fail(c, http.StatusNotFound, "supplier not found")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch supplier")
		return
	}
	utils.Success(c, http.StatusOK, "supplier fetched", toSupplierResponse(sup))
}

func (h *Handler) UpdateSupplier(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid supplier id")
		return
	}
	var req UpdateSupplierRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	sup, err := h.service.UpdateSupplier(id, req)
	if err != nil {
		if errors.Is(err, ErrSupplierNotFound) {
			utils.Fail(c, http.StatusNotFound, "supplier not found")
			return
		}
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "supplier updated", toSupplierResponse(sup))
}

// ---- Batch-wise stock ----

func (h *Handler) GetMedicineBatches(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid medicine id")
		return
	}
	list, err := h.service.GetMedicineBatches(id)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch batches")
		return
	}
	resp := make([]BatchResponse, 0, len(list))
	for i := range list {
		resp = append(resp, toBatchResponse(&list[i]))
	}
	utils.Success(c, http.StatusOK, "batches fetched", resp)
}

// ---- Purchasing ----

func (h *Handler) CreatePurchase(c *gin.Context) {
	var req CreatePurchaseRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	inv, err := h.service.CreatePurchase(req, currentUserID(c))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusCreated, "purchase draft created", toPurchaseResponse(inv))
}

func (h *Handler) UpdatePurchase(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid purchase id")
		return
	}
	var req CreatePurchaseRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	inv, err := h.service.UpdatePurchase(id, req)
	if err != nil {
		h.purchaseError(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "purchase draft updated", toPurchaseResponse(inv))
}

func (h *Handler) FinalizePurchase(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid purchase id")
		return
	}
	inv, err := h.service.FinalizePurchase(id, currentUserID(c))
	if err != nil {
		h.purchaseError(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "purchase finalized, stock received", toPurchaseResponse(inv))
	if h.audit != nil {
		_ = h.audit.Log(c, "pharmacy.purchase.finalize", "purchase_invoice", id.String())
	}
}

func (h *Handler) GetPurchase(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid purchase id")
		return
	}
	inv, err := h.service.GetPurchase(id)
	if err != nil {
		h.purchaseError(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "purchase fetched", toPurchaseResponse(inv))
}

func (h *Handler) ListPurchases(c *gin.Context) {
	list, err := h.service.ListPurchases(c.Query("status"), c.Query("supplier_id"))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch purchases")
		return
	}
	resp := make([]PurchaseResponse, 0, len(list))
	for i := range list {
		resp = append(resp, toPurchaseResponse(&list[i]))
	}
	utils.Success(c, http.StatusOK, "purchases fetched", resp)
}

func (h *Handler) purchaseError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrPurchaseNotFound):
		utils.Fail(c, http.StatusNotFound, "purchase invoice not found")
	case errors.Is(err, ErrPurchaseNotDraft):
		utils.Fail(c, http.StatusConflict, "purchase is already finalized or cancelled")
	case errors.Is(err, ErrNoPurchaseItems):
		utils.Fail(c, http.StatusBadRequest, "purchase invoice has no items")
	default:
		utils.Fail(c, http.StatusBadRequest, err.Error())
	}
}
