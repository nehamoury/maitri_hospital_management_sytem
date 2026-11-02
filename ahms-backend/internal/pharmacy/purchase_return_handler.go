package pharmacy

import (
	"errors"
	"net/http"

	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// ReturnPurchaseLine godoc
// @Summary      Return a finalized purchase line to the supplier
// @Description  Reduces batch and cached stock, writes a PURCHASE_RETURN ledger entry and credits the invoice.
// @Tags         pharmacy
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id      path    string                  true "Purchase invoice id"
// @Param        request body    PurchaseReturnRequest   true "Return"
// @Success      200 {object} utils.APIResponse{data=PurchaseResponse}
// @Router       /purchases/{id}/returns [post]
func (h *Handler) ReturnPurchaseLine(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid purchase id")
		return
	}
	var req PurchaseReturnRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userIDStr, _ := c.Get("user_id")
	userID, _ := uuid.Parse(userIDStr.(string))

	inv, err := h.service.ReturnPurchaseLine(id, req, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrPurchaseNotFound), errors.Is(err, ErrPurchaseItemNotFound):
			utils.Fail(c, http.StatusNotFound, "purchase or line not found")
		case errors.Is(err, ErrPurchaseNotFinalized):
			utils.Fail(c, http.StatusConflict, "purchase must be finalized before returning")
		case errors.Is(err, ErrReturnExceedsStock):
			utils.Fail(c, http.StatusConflict, "return quantity exceeds stock on hand for this batch")
		case errors.Is(err, ErrBatchNotFound):
			utils.Fail(c, http.StatusNotFound, "batch not found for this line")
		default:
			utils.Fail(c, http.StatusBadRequest, err.Error())
		}
		return
	}
	if h.audit != nil {
		_ = h.audit.Log(c, "purchase.return", "purchase_invoice", id.String())
	}
	utils.Success(c, http.StatusOK, "purchase line returned", toPurchaseResponse(inv))
}
