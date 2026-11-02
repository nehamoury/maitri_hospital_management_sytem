package pagesettings

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/gin-gonic/gin"
)

// RegisterEnabledRoute exposes the minimal key/boolean configuration to any
// caller (staff or patient portal, including unauthenticated login screens).
// No metadata or updater identity is disclosed here.
func RegisterEnabledRoute(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware) {
	rg.GET("/page-settings/enabled", handler.Enabled)
}

// RegisterAdminRoutes mounts the configuration APIs. These routes are
// intentionally not guarded by a page toggle, preventing accidental lockout.
func RegisterAdminRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, permMW *middleware.PermissionMiddleware) {
	group := rg.Group("/page-settings")
	group.Use(authMW.RequireAuth())
	{
		group.GET("", permMW.RequirePermission(models.PermConfigManage), handler.List)
		group.PATCH("/:key", permMW.RequirePermission(models.PermConfigManage), handler.Update)
	}
}
