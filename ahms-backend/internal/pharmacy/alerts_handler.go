package pharmacy

import (
	"net/http"

	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
)

// GetStockAlerts godoc
// @Summary      Pharmacy stock and expiry alerts
// @Description  Returns out-of-stock, low-stock, expired and near-expiry alerts derived from batches.
// @Tags         pharmacy
// @Produce      json
// @Security     BearerAuth
// @Success      200 {object} utils.APIResponse{data=StockAlertsResponse}
// @Router       /medicines/alerts [get]
func (h *Handler) GetStockAlerts(c *gin.Context) {
	alerts, err := h.service.GetStockAlerts()
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to load stock alerts")
		return
	}
	utils.Success(c, http.StatusOK, "alerts fetched", alerts)
}
