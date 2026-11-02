package records

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/gin-gonic/gin"
)

// RegisterRoutes mounts vital records endpoints under /records.
func RegisterRoutes(
	rg *gin.RouterGroup,
	handler *Handler,
	authMW *middleware.AuthMiddleware,
	permMW *middleware.PermissionMiddleware,
) {
	group := rg.Group("/records")
	group.Use(authMW.RequireAuth())
	{
		// Birth Records
		births := group.Group("/birth")
		{
			births.GET("", permMW.RequirePermission(models.PermRecordView), handler.ListBirths)
			births.GET("/:id", permMW.RequirePermission(models.PermRecordView), handler.GetBirthByID)
			births.POST("", permMW.RequirePermission(models.PermRecordCreate), handler.CreateBirth)
			births.PUT("/:id", permMW.RequirePermission(models.PermRecordUpdate), handler.UpdateBirth)
			births.DELETE("/:id", permMW.RequirePermission(models.PermRecordDelete), handler.DeleteBirth)
		}

		// Death Records
		deaths := group.Group("/death")
		{
			deaths.GET("", permMW.RequirePermission(models.PermRecordView), handler.ListDeaths)
			deaths.GET("/:id", permMW.RequirePermission(models.PermRecordView), handler.GetDeathByID)
			deaths.POST("", permMW.RequirePermission(models.PermRecordCreate), handler.CreateDeath)
			deaths.PUT("/:id", permMW.RequirePermission(models.PermRecordUpdate), handler.UpdateDeath)
			deaths.DELETE("/:id", permMW.RequirePermission(models.PermRecordDelete), handler.DeleteDeath)
		}
	}
}

