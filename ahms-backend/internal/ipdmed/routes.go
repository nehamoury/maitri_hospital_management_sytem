package ipdmed

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/pagesettings"
	"github.com/gin-gonic/gin"
)

// RegisterRoutes mounts the IPD medication endpoints. Everything is guarded by
// the IPD page availability, the caller's data scope and the medication
// permission set.
func RegisterRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, permMW *middleware.PermissionMiddleware, scopeMW gin.HandlerFunc, pageGate func(...string) gin.HandlerFunc) {
	// Admission-scoped resources.
	adm := rg.Group("/ipd/admissions/:id")
	adm.Use(authMW.RequireAuth(), scopeMW, pageGate(pagesettings.PageIPD))
	{
		adm.GET("/medication-orders", permMW.RequirePermission(models.PermIPDMedicationView), handler.ListOrders)
		adm.POST("/medication-orders", permMW.RequirePermission(models.PermIPDMedicationOrder), handler.CreateOrder)
		adm.GET("/medication-chart", permMW.RequirePermission(models.PermIPDMedicationView), handler.GetMedicationChart)
		adm.GET("/medication-history", permMW.RequirePermission(models.PermIPDMedicationView), handler.GetMedicationHistory)
		adm.POST("/prescription-documents", permMW.RequirePermission(models.PermIPDMedicationUpload), handler.UploadDocument)
		adm.GET("/prescription-documents", permMW.RequirePermission(models.PermIPDMedicationView), handler.ListDocuments)
		adm.GET("/prescription-documents/:docId", permMW.RequirePermission(models.PermIPDMedicationView), handler.DownloadDocument)
	}

	// Order lifecycle.
	orders := rg.Group("/ipd/medication-orders")
	orders.Use(authMW.RequireAuth(), scopeMW, pageGate(pagesettings.PageIPD))
	{
		orders.GET("/:id", permMW.RequirePermission(models.PermIPDMedicationView), handler.GetOrder)
		orders.PUT("/:id", permMW.RequirePermission(models.PermIPDMedicationOrder), handler.ModifyOrder)
		orders.POST("/:id/verify", permMW.RequirePermission(models.PermIPDMedicationVerify), handler.VerifyOrder)
		orders.POST("/:id/discontinue", permMW.RequirePermission(models.PermIPDMedicationOrder), handler.DiscontinueOrder)
		orders.POST("/:id/cancel", permMW.RequirePermission(models.PermIPDMedicationOrder), handler.CancelOrder)
		orders.GET("/:id/history", permMW.RequirePermission(models.PermIPDMedicationView), handler.GetOrderHistory)
	}

	// Nurse MAR.
	mar := rg.Group("/ipd/medication-administrations")
	mar.Use(authMW.RequireAuth(), scopeMW, pageGate(pagesettings.PageIPD))
	{
		mar.POST("", permMW.RequirePermission(models.PermIPDMedicationAdminister), handler.RecordAdministration)
	}

	// Handwritten prescription document workflow.
	docs := rg.Group("/ipd/prescription-documents")
	docs.Use(authMW.RequireAuth(), scopeMW, pageGate(pagesettings.PageIPD))
	{
		docs.POST("/:id/transcribe", permMW.RequirePermission(models.PermIPDMedicationOrder), handler.TranscribeDocument)
		docs.POST("/:id/verify", permMW.RequirePermission(models.PermIPDMedicationVerify), handler.VerifyDocument)
		docs.POST("/:id/clarify", permMW.RequirePermission(models.PermIPDMedicationOrder), handler.ClarifyDocument)
	}
}
