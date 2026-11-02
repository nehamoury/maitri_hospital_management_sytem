package pharmacy

import (
	"errors"
	"net/http"

	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// ReturnDispensing godoc
// @Summary      Return / reverse a completed dispensing
// @Description  Restocks the original batches, restores the prescription quantities and refunds the pharmacy bill. Idempotent.
// @Tags         pharmacy
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id      path    string                     true "Dispensing id"
// @Param        request body    ReturnDispensingRequest    true "Reason"
// @Success      200 {object} utils.APIResponse{data=DispenseResponse}
// @Router       /dispensings/{id}/return [post]
func (h *Handler) ReturnDispensing(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid dispensing id")
		return
	}
	var req ReturnDispensingRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userIDStr, _ := c.Get("user_id")
	userID, _ := uuid.Parse(userIDStr.(string))

	disp, duplicate, err := h.service.ReturnDispensing(id, req, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrDispensingNotFound):
			utils.Fail(c, http.StatusNotFound, "dispensing not found")
		case errors.Is(err, ErrDispensingNotReversible):
			utils.Fail(c, http.StatusConflict, "dispensing is already returned or not completable")
		default:
			utils.Fail(c, http.StatusBadRequest, err.Error())
		}
		return
	}
	if !duplicate && h.audit != nil {
		_ = h.audit.Log(c, "dispensing.return", "dispensing", id.String())
	}
	utils.Success(c, http.StatusOK, "dispensing returned", toDispenseResponse(disp, duplicate))
}
