package pagesettings

import (
	"errors"
	"net/http"

	"github.com/ahms/backend/internal/audit"
	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type Handler struct {
	service *Service
	audit   *audit.Recorder
}

func NewHandler(service *Service) *Handler                   { return &Handler{service: service} }
func (h *Handler) SetAuditRecorder(recorder *audit.Recorder) { h.audit = recorder }

// List returns the full metadata table for Page Management administrators.
func (h *Handler) List(c *gin.Context) {
	settings, err := h.service.List()
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to load page settings")
		return
	}
	utils.Success(c, http.StatusOK, "page settings fetched", settings)
}

// Enabled returns only stable keys and booleans needed by route/navigation
// guards. It is available to every authenticated staff user.
func (h *Handler) Enabled(c *gin.Context) {
	utils.Success(c, http.StatusOK, "enabled page configuration fetched", gin.H{
		"pages": h.service.EnabledMap(),
	})
}

type updateRequest struct {
	Enabled *bool `json:"enabled" binding:"required"`
}

// Update changes one known page key. Unknown keys and missing boolean values
// are rejected server-side.
func (h *Handler) Update(c *gin.Context) {
	var req updateRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Enabled == nil {
		utils.Fail(c, http.StatusBadRequest, "enabled must be a boolean")
		return
	}
	userID, err := uuid.Parse(c.GetString("user_id"))
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	setting, changed, err := h.service.SetEnabled(c.Param("key"), *req.Enabled, userID)
	if err != nil {
		if errors.Is(err, ErrInvalidPageKey) || errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusBadRequest, "invalid page key")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to update page setting")
		return
	}
	if changed && h.audit != nil {
		_ = h.audit.Log(c, "page_setting.update", "page_setting", setting.PageKey)
	}
	utils.Success(c, http.StatusOK, "page setting updated", setting)
}
