package notifications

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type Handler struct {
	service Service
}

func NewHandler(service Service) *Handler {
	return &Handler{service: service}
}

func currentUserID(c *gin.Context) (uuid.UUID, bool) {
	v, exists := c.Get("user_id")
	if !exists {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(v.(string))
	if err != nil {
		return uuid.Nil, false
	}
	return id, true
}

func (h *Handler) List(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "authentication required")
		return
	}
	unread := c.Query("unread") == "true"
	category := c.Query("category")
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "50"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	items, total, err := h.service.List(userID, unread, category, limit, offset)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch notifications")
		return
	}
	utils.Success(c, http.StatusOK, "notifications fetched", gin.H{
		"items":  items,
		"total":  total,
		"limit":  limit,
		"offset": offset,
	})
}

func (h *Handler) UnreadCount(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "authentication required")
		return
	}
	n, err := h.service.UnreadCount(userID)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch unread count")
		return
	}
	utils.Success(c, http.StatusOK, "unread count fetched", gin.H{"unread": n})
}

func (h *Handler) MarkRead(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "authentication required")
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid notification id")
		return
	}
	if err := h.service.MarkRead(userID, id); err != nil {
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "notification not found")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to mark notification as read")
		return
	}
	utils.Success(c, http.StatusOK, "notification marked as read", nil)
}

func (h *Handler) MarkAllRead(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "authentication required")
		return
	}
	if err := h.service.MarkAllRead(userID); err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to mark all notifications as read")
		return
	}
	utils.Success(c, http.StatusOK, "all notifications marked as read", nil)
}

func (h *Handler) Delete(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "authentication required")
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid notification id")
		return
	}
	if err := h.service.Delete(userID, id); err != nil {
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "notification not found")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to delete notification")
		return
	}
	utils.Success(c, http.StatusOK, "notification deleted", nil)
}
