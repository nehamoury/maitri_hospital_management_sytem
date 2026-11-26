package doctorleaves

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/gin-gonic/gin"
)

func RegisterRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, permMW *middleware.PermissionMiddleware, scopeMW gin.HandlerFunc) {
	authed := rg.Group("")
	authed.Use(authMW.RequireAuth())
	if scopeMW != nil {
		authed.Use(scopeMW)
	}

	// Schedules
	sched := authed.Group("/doctor-schedules")
	{
		sched.GET("", permMW.RequirePermission(models.PermDoctorView), handler.ListSchedules)
		sched.GET("/me", permMW.RequirePermission(models.PermDoctorView), handler.MySchedule)
		sched.GET("/stats", permMW.RequirePermission(models.PermDoctorView), handler.GetStats)
		// Schedule writes are allowed either through the global admin
		// permission (doctor.update) or through the doctor self permission
		// (doctor.schedule.self). The handler forces the doctor's own
		// doctor_id whenever the request is scoped to a doctor.
		sched.POST("/sync", permMW.RequireAnyPermission(models.PermDoctorUpdate, models.PermDoctorScheduleSelf), handler.SyncSchedules)
		sched.PUT("/sync", permMW.RequireAnyPermission(models.PermDoctorUpdate, models.PermDoctorScheduleSelf), handler.SyncSchedules)
		sched.POST("", permMW.RequireAnyPermission(models.PermDoctorUpdate, models.PermDoctorScheduleSelf), handler.CreateSchedule)
		sched.PUT("/:id", permMW.RequireAnyPermission(models.PermDoctorUpdate, models.PermDoctorScheduleSelf), handler.UpdateSchedule)
		sched.DELETE("/:id", permMW.RequireAnyPermission(models.PermDoctorUpdate, models.PermDoctorScheduleSelf), handler.DeleteSchedule)
	}

	// Leaves
	leaves := authed.Group("/doctor-leaves")
	{
		leaves.GET("", permMW.RequirePermission(models.PermDoctorView), handler.ListLeaves)
		leaves.POST("", permMW.RequirePermission(models.PermDoctorView), handler.ApplyLeave)
		leaves.PUT("/:id/approve", permMW.RequirePermission(models.PermDoctorUpdate), handler.ApproveLeave)
		leaves.PUT("/:id/reject", permMW.RequirePermission(models.PermDoctorUpdate), handler.RejectLeave)
		leaves.GET("/history", permMW.RequirePermission(models.PermDoctorView), handler.History)
	}

	// Availability
	authed.GET("/doctor-availability", permMW.RequirePermission(models.PermDoctorView), handler.Availability)

	// Affected appointments & reassignment
	authed.GET("/affected-appointments", permMW.RequirePermission(models.PermAppointmentView), handler.AffectedAppointments)
	authed.PUT("/appointments/:id/reassign", permMW.RequirePermission(models.PermAppointmentUpdate), handler.ReassignAppointment)
}