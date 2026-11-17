package prescriptions

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/pagesettings"
	"github.com/gin-gonic/gin"
)

// RegisterRoutes mounts prescription endpoints. Writing requires
// prescription.create (doctors); verification/cancellation have dedicated
// permissions and a strict state machine; dispensing lives in the pharmacy
// module. The legacy PATCH /status route is intentionally not registered: the
// lifecycle must not be mutated outside verify/cancel/dispensing.
func RegisterRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, permMW *middleware.PermissionMiddleware, scopeMW gin.HandlerFunc, pageGate func(...string) gin.HandlerFunc) {
	group := rg.Group("")
	group.Use(authMW.RequireAuth())
	group.Use(scopeMW)
	{
		group.GET("/encounters/:id/prescriptions", pageGate(pagesettings.PagePrescriptions), permMW.RequirePermission(models.PermPrescriptionView), handler.GetByEncounter)
		group.POST("/encounters/:id/prescriptions", pageGate(pagesettings.PagePrescriptions), permMW.RequirePermission(models.PermPrescriptionCreate), handler.Create)

		group.GET("/prescriptions", pageGate(pagesettings.PagePrescriptions, pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPrescriptionView), handler.List)
		group.GET("/prescriptions/:id", pageGate(pagesettings.PagePrescriptions, pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPrescriptionView), handler.Get)
		group.GET("/prescriptions/:id/print", pageGate(pagesettings.PagePrescriptions, pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPrescriptionPrint), handler.Print)
		group.GET("/prescriptions/:id/history", pageGate(pagesettings.PagePrescriptions, pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPrescriptionView), handler.History)

		group.POST("/prescriptions/:id/verify", pageGate(pagesettings.PagePrescriptions, pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPrescriptionVerify), handler.Verify)
		group.POST("/prescriptions/:id/cancel", pageGate(pagesettings.PagePrescriptions, pagesettings.PagePharmacy), permMW.RequirePermission(models.PermPrescriptionCancel), handler.Cancel)
	}
}
