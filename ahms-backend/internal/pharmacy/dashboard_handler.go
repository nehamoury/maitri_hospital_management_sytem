package pharmacy

import (
	"net/http"

	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
)

// GetDashboard godoc
// @Summary      Pharmacy dashboard snapshot (KPIs, dispensing queue, activity)
// @Tags         pharmacy
// @Produce      json
// @Security     BearerAuth
// @Success      200 {object} utils.APIResponse{data=PharmacyDashboard}
// @Router       /pharmacy/dashboard [get]
func (h *Handler) GetDashboard(c *gin.Context) {
	data, err := h.service.Dashboard(pharmacyScope(c))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to build pharmacy dashboard")
		return
	}
	utils.Success(c, http.StatusOK, "pharmacy dashboard fetched", data)
}
