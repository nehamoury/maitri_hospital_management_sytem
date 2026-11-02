package pharmacy

import (
	"errors"
	"net/http"

	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// AdjustBatch godoc
// @Summary      Write off / adjust a single stock batch
// @Description  Applies a signed batch-level correction (write-off, damage, expiry disposal or approved recount) and records it in the inventory ledger.
// @Tags         pharmacy
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id      path    string                true "Batch id"
// @Param        request body    BatchAdjustRequest    true "Adjustment"
// @Success      200 {object} utils.APIResponse{data=BatchResponse}
// @Router       /batches/{id}/adjust [post]
func (h *Handler) AdjustBatch(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid batch id")
		return
	}
	var req BatchAdjustRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userIDStr, _ := c.Get("user_id")
	userID, _ := uuid.Parse(userIDStr.(string))
	batch, err := h.service.AdjustBatch(id, req, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrBatchNotFound):
			utils.Fail(c, http.StatusNotFound, "batch not found")
		default:
			utils.Fail(c, http.StatusBadRequest, err.Error())
		}
		return
	}
	if h.audit != nil {
		_ = h.audit.Log(c, "inventory.batch-adjust", "batch", id.String())
	}
	utils.Success(c, http.StatusOK, "batch adjusted", toBatchResponse(batch))
}
