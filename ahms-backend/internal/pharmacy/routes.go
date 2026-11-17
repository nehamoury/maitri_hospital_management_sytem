package pharmacy

import (
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/gin-gonic/gin"
)

// RegisterRoutes mounts pharmacy endpoints. Medicine master + stock
// adjustments require inventory.manage (pharmacists); dispensing against a
// prescription requires pharmacy.dispense.
func RegisterRoutes(rg *gin.RouterGroup, handler *Handler, authMW *middleware.AuthMiddleware, permMW *middleware.PermissionMiddleware, scopeMW gin.HandlerFunc) {
	dash := rg.Group("/pharmacy")
	dash.Use(authMW.RequireAuth(), scopeMW)
	{
		dash.GET("/dashboard", permMW.RequirePermission(models.PermPharmacyView), handler.GetDashboard)
	}

	group := rg.Group("/medicines")
	group.Use(authMW.RequireAuth(), scopeMW)
	{
		group.POST("", permMW.RequirePermission(models.PermPharmacyStock), handler.CreateMedicine)
		group.GET("", permMW.RequirePermission(models.PermPharmacyView), handler.ListMedicines)
		group.GET("/alerts", permMW.RequirePermission(models.PermPharmacyView), handler.GetStockAlerts)
		group.GET("/:id", permMW.RequirePermission(models.PermPharmacyView), handler.GetMedicine)
		group.GET("/:id/batches", permMW.RequirePermission(models.PermPharmacyView), handler.GetMedicineBatches)
		group.PUT("/:id", permMW.RequirePermission(models.PermPharmacyStock), handler.UpdateMedicine)
		group.POST("/:id/stock", permMW.RequirePermission(models.PermPharmacyStock), handler.AdjustStock)
		group.POST("/:id/receive", permMW.RequirePermission(models.PermPharmacyStock), handler.ReceiveStock)
		group.POST("/:id/return", permMW.RequirePermission(models.PermPharmacyStock), handler.ReturnStock)
		group.GET("/:id/transactions", permMW.RequirePermission(models.PermPharmacyView), handler.ListTransactions)
	}

	sup := rg.Group("/suppliers")
	sup.Use(authMW.RequireAuth(), scopeMW)
	{
		sup.POST("", permMW.RequirePermission(models.PermPharmacyPurchase), handler.CreateSupplier)
		sup.GET("", permMW.RequirePermission(models.PermPharmacyView), handler.ListSuppliers)
		sup.GET("/:id", permMW.RequirePermission(models.PermPharmacyView), handler.GetSupplier)
		sup.PUT("/:id", permMW.RequirePermission(models.PermPharmacyPurchase), handler.UpdateSupplier)
	}

	pur := rg.Group("/purchases")
	pur.Use(authMW.RequireAuth(), scopeMW)
	{
		pur.POST("", permMW.RequirePermission(models.PermPharmacyPurchase), handler.CreatePurchase)
		pur.GET("", permMW.RequirePermission(models.PermPharmacyView), handler.ListPurchases)
		pur.GET("/:id", permMW.RequirePermission(models.PermPharmacyView), handler.GetPurchase)
		pur.PUT("/:id", permMW.RequirePermission(models.PermPharmacyPurchase), handler.UpdatePurchase)
		pur.POST("/:id/finalize", permMW.RequirePermission(models.PermPharmacyPurchase), handler.FinalizePurchase)
		pur.POST("/:id/returns", permMW.RequirePermission(models.PermPharmacyPurchase), handler.ReturnPurchaseLine)
	}

	rx := rg.Group("/prescriptions")
	rx.Use(authMW.RequireAuth(), scopeMW)
	{
		rx.POST("/:id/dispense", permMW.RequirePermission(models.PermPharmacyDispense), handler.Dispense)
	}

	batch := rg.Group("/batches")
	batch.Use(authMW.RequireAuth(), scopeMW)
	{
		batch.POST("/:id/adjust", permMW.RequirePermission(models.PermPharmacyStock), handler.AdjustBatch)
	}

	disp := rg.Group("/dispensings")
	disp.Use(authMW.RequireAuth(), scopeMW)
	{
		disp.POST("/:id/return", permMW.RequirePermission(models.PermPharmacyDispense), handler.ReturnDispensing)
	}

	// IPD medication issues (doctor order -> pharmacy issue -> IPD bill).
	ipdOrders := rg.Group("/ipd-orders")
	ipdOrders.Use(authMW.RequireAuth(), scopeMW)
	{
		ipdOrders.GET("", permMW.RequirePermission(models.PermIPDMedicationView), handler.ListIPDOrders)
		ipdOrders.POST("/issue", permMW.RequirePermission(models.PermIPDMedicationDispense), handler.IssueIPDOrder)
	}
	ipdIssues := rg.Group("/ipd-issues")
	ipdIssues.Use(authMW.RequireAuth(), scopeMW)
	{
		ipdIssues.GET("", permMW.RequirePermission(models.PermIPDMedicationView), handler.ListIPDIssues)
		ipdIssues.POST("/:id/return", permMW.RequirePermission(models.PermIPDMedicationReturn), handler.ReturnIPDIssue)
	}

	// Patient-scoped pharmacy history for the role-aware patient detail view.
	// Dispensing/return history is only exposed under pharmacy.view.
	patientHistory := rg.Group("/patients")
	patientHistory.Use(authMW.RequireAuth(), scopeMW)
	{
		patientHistory.GET("/:id/pharmacy-history", permMW.RequirePermission(models.PermPharmacyView), handler.PatientDispensingHistory)
	}
}
