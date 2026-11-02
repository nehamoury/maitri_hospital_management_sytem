package prescriptions

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/pagesettings"
	"github.com/gin-gonic/gin"
)

// RegisterRoutes mounts prescription endpoints. Writing requires
// prescription.create (doctors); status updates require pharmacy.dispense
// (pharmacist marks dispensing progress); reads require prescription.view.
func RegisterRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, permMW *middleware.PermissionMiddleware, scopeMW gin.HandlerFunc, pageGate func(...string) gin.HandlerFunc) {
	group := rg.Group("")
	group.Use(authMW.RequireAuth())
	group.Use(scopeMW)
	{
		group.GET("/encounters/:id/prescriptions", pageGate(pagesettings.PagePrescriptions), permMW.RequirePermission(models.PermPrescriptionView), handler.GetByEncounter)
		group.POST("/encounters/:id/prescriptions", pageGate(pagesettings.PagePrescriptions), permMW.RequirePermission(models.PermPrescriptionCreate), handler.Create)

		group.GET("/prescriptions", pageGate(pagesettings.PagePrescriptions, pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPharmacyDispense), handler.List)
		group.GET("/prescriptions/:id", pageGate(pagesettings.PagePrescriptions, pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPrescriptionView), handler.Get)
		group.GET("/prescriptions/:id/print", pageGate(pagesettings.PagePrescriptions, pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPrescriptionPrint), handler.Print)
		group.PATCH("/prescriptions/:id/status", pageGate(pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPharmacyDispense), handler.UpdateStatus)
	}
}
