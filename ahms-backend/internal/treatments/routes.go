package treatments

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/pagesettings"
	"github.com/gin-gonic/gin"
)

func RegisterRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, permMW *middleware.PermissionMiddleware, pageGate func(...string) gin.HandlerFunc) {
	group := rg.Group("")
	group.Use(authMW.RequireAuth())
	{
		group.GET("/procedure-types", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentView), handler.ProcedureTypes)
		group.GET("/therapists", pageGate(pagesettings.PageTreatmentPlans, pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentView), handler.Therapists)
		group.GET("/treatment-rooms", pageGate(pagesettings.PageTreatmentPlans, pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentView), handler.Rooms)
		group.GET("/treatment-holidays", pageGate(pagesettings.PageTreatmentPlans, pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentView), handler.Holidays)

		group.POST("/treatment-plans", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentCreate), handler.Create)
		group.GET("/treatment-plans", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentView), handler.List)
		group.GET("/treatment-plans/:id", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentView), handler.Get)
		group.GET("/treatment-plans/:id/print", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentView), handler.Print)
		group.PATCH("/treatment-plans/:id", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentUpdate), handler.Update)
		group.POST("/treatment-plans/:id/approve", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentApprove), handler.Approve)
		group.POST("/treatment-plans/:id/cancel", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentUpdate), handler.Cancel)
		group.POST("/treatment-plans/:id/complete", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentComplete), handler.Complete)
		group.GET("/treatment-plans/:id/reassign-therapist/preview", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentAssign), handler.ReassignTherapistPreview)
		group.POST("/treatment-plans/:id/reassign-therapist", pageGate(pagesettings.PageTreatmentPlans), permMW.RequirePermission(models.PermTreatmentAssign), handler.ReassignTherapist)

		group.GET("/treatment-sessions/notes", pageGate(pagesettings.PageProgressNotes), permMW.RequirePermission(models.PermTreatmentView), handler.ProgressNotes)
		group.GET("/treatment-sessions/today", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.TodaySessions)
		group.GET("/treatment-sessions/dashboard", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentView), handler.TherapistDashboard)
		group.POST("/treatment-sessions/:id/start", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.StartSession)
		group.POST("/treatment-sessions/:id/complete", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.CompleteSession)
		group.POST("/treatment-sessions/:id/no-show", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.NoShow)
		group.POST("/treatment-sessions/:id/cancel", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.CancelSession)
		group.POST("/treatment-sessions/:id/notes", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.AddNote)
		group.POST("/treatment-sessions/:id/reschedule", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentReschedule), handler.Reschedule)
		group.POST("/treatment-sessions/:id/reschedule-request", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentSession), handler.RequestReschedule)
		group.POST("/treatment-sessions/reschedule-requests/:id/review", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentReschedule), handler.ReviewReschedule)
		group.PATCH("/treatment-sessions/:id/therapist", pageGate(pagesettings.PageTreatmentSessions), permMW.RequirePermission(models.PermTreatmentAssign), handler.ReassignSessionTherapist)
	}
}
