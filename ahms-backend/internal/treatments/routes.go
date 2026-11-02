package treatments

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/pagesettings"
	"github.com/gin-gonic/gin"
)

// RegisterRoutes mounts the treatment engine endpoints. Plan lifecycle
// operations require treatment.create/update/approve/complete; session
// execution requires treatment.session; viewing requires treatment.view.
func RegisterRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, permMW *middleware.PermissionMiddleware, pageGate func(...string) gin.HandlerFunc) {
	group := rg.Group("")
	group.Use(authMW.RequireAuth())
	{
		// Reference data
		group.GET("/procedure-types", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentView), handler.ProcedureTypes)
		group.GET("/therapists", pageGate(pagesettings.PageTreatmentPlans, pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentView), handler.Therapists)

		// Plans
		group.POST("/treatment-plans", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentCreate), handler.Create)
		group.GET("/treatment-plans", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentView), handler.List)
		group.GET("/treatment-plans/:id", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentView), handler.Get)
		group.GET("/treatment-plans/:id/print", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentView), handler.Print)
		group.PATCH("/treatment-plans/:id", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentUpdate), handler.Update)
		group.POST("/treatment-plans/:id/approve", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentApprove), handler.Approve)
		group.POST("/treatment-plans/:id/cancel", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentUpdate), handler.Cancel)
		group.POST("/treatment-plans/:id/complete", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentComplete), handler.Complete)
		group.POST("/treatment-plans/:id/reassign-therapist", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentUpdate), handler.ReassignTherapist)

		// Sessions
		group.GET("/treatment-sessions/today", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.TodaySessions)
		group.POST("/treatment-sessions/:id/start", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.StartSession)
		group.POST("/treatment-sessions/:id/complete", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.CompleteSession)
		group.POST("/treatment-sessions/:id/skip", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.SkipSession)
		group.PATCH("/treatment-sessions/:id/therapist", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentUpdate), handler.ReassignSessionTherapist)
	}
}
