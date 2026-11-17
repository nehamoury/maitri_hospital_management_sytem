package notifications

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/gin-gonic/gin"
)

func RegisterRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, permMW *middleware.PermissionMiddleware, scopeMW gin.HandlerFunc) {
	group := rg.Group("/notifications")
	group.Use(authMW.RequireAuth(), scopeMW)
	{
		group.GET("", permMW.RequirePermission(models.PermNotificationView), handler.List)
		group.GET("/unread-count", permMW.RequirePermission(models.PermNotificationView), handler.UnreadCount)
		group.PATCH("/:id/read", permMW.RequirePermission(models.PermNotificationView), handler.MarkRead)
		group.PATCH("/read-all", permMW.RequirePermission(models.PermNotificationView), handler.MarkAllRead)
		group.DELETE("/:id", permMW.RequirePermission(models.PermNotificationView), handler.Delete)
	}
}
