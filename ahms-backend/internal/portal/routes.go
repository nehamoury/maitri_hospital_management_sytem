package portal

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/pagesettings"
	"github.com/gin-gonic/gin"
)

// RegisterRoutes mounts the patient portal endpoints. Login is public;
// everything else requires a PATIENT-scoped token.
func RegisterRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, pageGate func(...string) gin.HandlerFunc) {
	rg.POST("/portal/login", handler.Login)

	rg.POST("/portal/logout", authMW.RequireAuth(), middleware.RequireRoles("PATIENT"), handler.Logout)

	group := rg.Group("/portal")
	group.Use(authMW.RequireAuth(), middleware.RequireRoles("PATIENT"))
	{
		group.GET("/profile", handler.Profile)
		group.GET("/appointments", pageGate(pagesettings.PageAppointments), handler.Appointments)
		group.POST("/appointments", pageGate(pagesettings.PageAppointments), handler.BookAppointment)
		group.GET("/prescriptions", pageGate(pagesettings.PagePrescriptions), handler.Prescriptions)
		group.GET("/prescriptions/:id/print", pageGate(pagesettings.PagePrescriptions), handler.PrintPrescription)
		group.GET("/bills", pageGate(pagesettings.PageBilling), handler.Bills)
		group.GET("/bills/:id/print", pageGate(pagesettings.PageBilling), handler.PrintBill)
		group.GET("/diet", pageGate(pagesettings.PageDiet), handler.DietCharts)
	}
}

// RegisterRoutesWithLimiter mounts patient portal endpoints with rate limiting on login.
func RegisterRoutesWithLimiter(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, loginLimiter *middleware.RateLimiter, pageGate func(...string) gin.HandlerFunc) {
	rg.POST("/portal/login", loginLimiter.RateLimit(), handler.Login)
	rg.POST("/portal/activate", loginLimiter.RateLimit(), handler.Activate)

	rg.POST("/portal/logout", authMW.RequireAuth(), middleware.RequireRoles("PATIENT"), handler.Logout)

	group := rg.Group("/portal")
	group.Use(authMW.RequireAuth(), middleware.RequireRoles("PATIENT"))
	{
		group.GET("/profile", handler.Profile)
		group.GET("/appointments", pageGate(pagesettings.PageAppointments), handler.Appointments)
		group.POST("/appointments", pageGate(pagesettings.PageAppointments), handler.BookAppointment)
		group.GET("/prescriptions", pageGate(pagesettings.PagePrescriptions), handler.Prescriptions)
		group.GET("/prescriptions/:id/print", pageGate(pagesettings.PagePrescriptions), handler.PrintPrescription)
		group.GET("/bills", pageGate(pagesettings.PageBilling), handler.Bills)
		group.GET("/bills/:id/print", pageGate(pagesettings.PageBilling), handler.PrintBill)
		group.GET("/diet", pageGate(pagesettings.PageDiet), handler.DietCharts)
	}
}
