// Command api is the AHMS backend entrypoint.
//
// @title           AHMS Backend API
// @version         1.0
// @description     Ayurvedic Hospital Management System — Phase 1 API (Auth, Roles, Departments, Patients, Doctors, Appointments, Dashboard).
// @host            localhost:8080
// @BasePath        /api/v1
// @securityDefinitions.apikey  BearerAuth
// @in                          header
// @name                        Authorization
// @description                 Type "Bearer" followed by a space and the JWT access token.
package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/ahms/backend/internal/access"
	"github.com/ahms/backend/internal/appointments"
	"github.com/ahms/backend/internal/audit"
	"github.com/ahms/backend/internal/auth"
	"github.com/ahms/backend/internal/billing"
	"github.com/ahms/backend/internal/config"
	"github.com/ahms/backend/internal/consultations"
	"github.com/ahms/backend/internal/dashboard"
	"github.com/ahms/backend/internal/database"
	"github.com/ahms/backend/internal/departments"
	"github.com/ahms/backend/internal/doctorleaves"
	"github.com/ahms/backend/internal/diet"
	"github.com/ahms/backend/internal/doctors"
	"github.com/ahms/backend/internal/encounters"
	"github.com/ahms/backend/internal/ipd"
	"github.com/ahms/backend/internal/ipdmed"
	"github.com/ahms/backend/internal/lab"
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/notifications"
	"github.com/ahms/backend/internal/pagesettings"
	"github.com/ahms/backend/internal/patientdocs"
	"github.com/ahms/backend/internal/patients"
	"github.com/ahms/backend/internal/pharmacy"
	"github.com/ahms/backend/internal/portal"
	"github.com/ahms/backend/internal/prescriptions"
	"github.com/ahms/backend/internal/printdocs"
	"github.com/ahms/backend/internal/public"
	"github.com/ahms/backend/internal/records"
	"github.com/ahms/backend/internal/referrals"
	"github.com/ahms/backend/internal/reports"
	"github.com/ahms/backend/internal/roles"
	"github.com/ahms/backend/internal/timeline"
	"github.com/ahms/backend/internal/treatments"
	"github.com/ahms/backend/internal/uploads"
	"github.com/ahms/backend/internal/users"
	"github.com/ahms/backend/internal/utils"
	"github.com/ahms/backend/internal/websocket"
	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"

	_ "github.com/ahms/backend/docs" // generated Swagger docs (swag init)
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config error: %v", err)
	}

	db, err := database.Connect(cfg)
	if err != nil {
		log.Fatalf("database connection error: %v", err)
	}

	if err := database.Migrate(db); err != nil {
		log.Fatalf("migration error: %v", err)
	}
	pageSettingsService := pagesettings.NewService(pagesettings.NewRepository(db))
	if err := pageSettingsService.Initialize(); err != nil {
		log.Fatalf("page settings initialization error: %v", err)
	}
	if err := database.SeedRoles(db); err != nil {
		log.Fatalf("role seeding error: %v", err)
	}
	if err := database.SeedPermissions(db); err != nil {
		log.Fatalf("permission seeding error: %v", err)
	}
	if err := database.SeedSuperAdmin(
		db,
		"System Super Admin",
		os.Getenv("SEED_SUPER_ADMIN_EMAIL"),
		os.Getenv("SEED_SUPER_ADMIN_MOBILE"),
		os.Getenv("SEED_SUPER_ADMIN_PASSWORD"),
	); err != nil {
		log.Fatalf("super admin seeding error: %v", err)
	}
	if err := database.SyncDepartmentMaster(db); err != nil {
		log.Fatalf("department master sync error: %v", err)
	}
	if err := database.SeedProcedureTypes(db); err != nil {
		log.Fatalf("procedure type seeding error: %v", err)
	}
	if err := database.SeedWards(db); err != nil {
		log.Fatalf("ward/bed seeding error: %v", err)
	}
	if err := database.SeedLabTests(db); err != nil {
		log.Fatalf("lab tests seeding error: %v", err)
	}
	if err := database.SeedDietTemplates(db); err != nil {
		log.Fatalf("diet templates seeding error: %v", err)
	}
	if err := database.SeedDietFoodMasters(db); err != nil {
		log.Fatalf("diet food masters seeding error: %v", err)
	}

	if cfg.IsProduction() {
		gin.SetMode(gin.ReleaseMode)
	}

	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())

	// Trust reverse proxies (Caddy/nginx in the production topology) so that
	// c.ClientIP() resolves the real client IP — required for per-user rate
	// limiting and correct audit IPs. Defaults to loopback only; production
	// should set TRUSTED_PROXIES to the internal proxy CIDRs.
	if tp := os.Getenv("TRUSTED_PROXIES"); tp != "" {
		var proxies []string
		for _, p := range strings.Split(tp, ",") {
			if trimmed := strings.TrimSpace(p); trimmed != "" {
				proxies = append(proxies, trimmed)
			}
		}
		if len(proxies) > 0 {
			if err := router.SetTrustedProxies(proxies); err != nil {
				log.Printf("config: invalid TRUSTED_PROXIES ignored: %v", err)
			}
		}
	} else {
		_ = router.SetTrustedProxies([]string{"127.0.0.1", "::1"})
	}
	router.Use(middleware.CORS(cfg.AllowedOrigins))
	router.Use(middleware.SecurityHeaders(cfg))
	router.Use(middleware.BodySizeLimit(10 << 20)) // 10MB

	blacklist := middleware.NewTokenBlacklist(true)

	loginLimiter := middleware.NewRateLimiter(10, 1*time.Minute)
	portalLoginLimiter := middleware.NewRateLimiter(10, 1*time.Minute)

	router.GET("/health", func(c *gin.Context) {
		utils.Success(c, http.StatusOK, "AHMS backend is healthy", gin.H{"status": "up"})
	})

	router.Use(middleware.SwaggerProtection(cfg))
	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	// Uploaded files (patient photos, documents, referral attachments) are
	// NEVER served via a public static route. They are streamed only through
	// authenticated, ownership-checked API handlers (see patientdocs,
	// referrals and patients photo endpoints) so no PHI is reachable
	// without a valid session.
	// NOTE: Doctor photos are NOT private patient files, so we serve them publicly.
	uploadDir := uploads.TrimOrDefault(cfg.UploadDir)
	router.Static("/uploads/doctors", filepath.Join(uploadDir, "doctors"))

	jwtManager := utils.NewJWTManager(cfg.JWTSecret, cfg.JWTAccessTokenTTL, cfg.JWTRefreshTokenTTL)
	authMiddleware := middleware.NewAuthMiddleware(jwtManager, blacklist)
	permissionMiddleware := middleware.NewPermissionMiddleware(db)
	dataScopeMiddleware := middleware.DataScopeMiddleware(db)

	wsHub := websocket.NewHub()
	go wsHub.Run()

	router.GET("/ws", func(c *gin.Context) {
		// Token travels in the Sec-WebSocket-Protocol subprotocol header or
		// in the ahms_access cookie (both avoid URL query-string exposure).
		tokenStr := websocket.TokenFromRequest(c.Request)
		if tokenStr == "" {
			if v, err := c.Cookie("ahms_access"); err == nil {
				tokenStr = v
			}
		}
		if tokenStr == "" {
			c.JSON(401, gin.H{"error": "missing token"})
			return
		}
		claims, err := jwtManager.Parse(tokenStr)
		if err != nil || claims.TokenType != "access" || blacklist.IsBlacklisted(tokenStr) {
			c.JSON(401, gin.H{"error": "invalid token"})
			return
		}
		if claims.MustChangePassword {
			c.JSON(403, gin.H{"error": "password change required before continuing"})
			return
		}
		if claims.RoleName == "PATIENT" {
			c.JSON(403, gin.H{"error": "patients not allowed on system websocket"})
			return
		}

		// Role-wise stream: each session receives only the events for modules
		// its role can read. Front desk gets bookings and admissions,
		// billing gets invoices/payments, doctors and therapists get queue
		// changes — nobody gets a one-size-fits-all feed.
		var wsUser models.User
		allowed := map[string]bool{}
		if err := db.Preload("Role.Permissions").First(&wsUser, "id = ?", claims.UserID).Error; err == nil {
			perms := make([]string, 0, len(wsUser.Role.Permissions))
			for _, p := range wsUser.Role.Permissions {
				perms = append(perms, p.Name)
			}
			allowed = websocket.AllowedEventTypes(claims.RoleName, perms)
		} else {
			log.Printf("websocket: could not load permissions for user %s: %v (live stream disabled for this session)", claims.UserID, err)
		}

		websocket.ServeWsWithUser(wsHub, c.Writer, c.Request, allowed, claims.UserID)
	})

	apiV1 := router.Group("/api/v1")
	{
		auditService := audit.NewService(db)
		auditRecorder := audit.NewRecorder(auditService)
		pageGuard := pagesettings.NewGuard(pageSettingsService)

		authRepo := auth.NewRepository(db)
		authService := auth.NewService(authRepo, jwtManager, blacklist)
		authHandler := auth.NewHandler(authService)
		authHandler.SetAuditRecorder(auditRecorder)
		auth.RegisterRoutesWithLimiter(apiV1, authHandler, authMiddleware, loginLimiter)

		pageSettingsHandler := pagesettings.NewHandler(pageSettingsService)
		pageSettingsHandler.SetAuditRecorder(auditRecorder)
		pagesettings.RegisterEnabledRoute(apiV1, pageSettingsHandler, authMiddleware)

		// ---- Staff-facing API -------------------------------------------------
		// Everything under staffGroup is off-limits to patient-role tokens.
		// Patients have their own scoped surface at /api/v1/portal/* and the
		// /auth identity endpoints. RequireStaff runs before any permission
		// middleware, so a patient token is rejected even on routes whose
		// permission would otherwise match (e.g. patient.view).
		// Auth must run BEFORE RequireStaff() so role_name is present when the
		// guard runs. Per-route authMiddleware calls below are idempotent.
		staffGroup := apiV1.Group("", authMiddleware.RequireAuth(), middleware.RequireStaff())
		{
			pagesettings.RegisterAdminRoutes(staffGroup, pageSettingsHandler, authMiddleware, permissionMiddleware)

			// Most feature packages mount multiple endpoints below the supplied
			// group. A parent group applies one centralized availability guard
			// before the existing authentication, data-scope and RBAC middleware.
			moduleGroup := func(keys ...string) *gin.RouterGroup {
				group := staffGroup.Group("")
				group.Use(pageGuard.RequireAny(keys...))
				return group
			}
			sharedReadGroup := func(primary string, readDependencies ...string) *gin.RouterGroup {
				group := staffGroup.Group("")
				group.Use(pageGuard.RequirePrimaryWithSharedReads(primary, readDependencies...))
				return group
			}

			deptRepo := departments.NewRepository(db)
			deptService := departments.NewService(deptRepo)
			deptHandler := departments.NewHandler(deptService)
			departments.RegisterRoutes(sharedReadGroup(pagesettings.PageDepartments,
				pagesettings.PageDoctors, pagesettings.PageAppointments, pagesettings.PageOPD,
				pagesettings.PageReferrals, pagesettings.PageIPD, pagesettings.PageReports),
				deptHandler, authMiddleware, permissionMiddleware)

			doctorRepo := doctors.NewRepository(db)
			doctorService := doctors.NewService(doctorRepo)
			doctorHandler := doctors.NewHandler(doctorService)
			doctorHandler.SetAuditRecorder(auditRecorder)
			doctors.RegisterRoutes(sharedReadGroup(pagesettings.PageDoctors,
				pagesettings.PageAppointments, pagesettings.PageOPD, pagesettings.PageConsultations,
				pagesettings.PageReferrals, pagesettings.PageTreatmentPlans, pagesettings.PageIPD,
				pagesettings.PageLaboratory, pagesettings.PageReports),
				doctorHandler, authMiddleware, permissionMiddleware)

			dlRepo := doctorleaves.NewRepository(db)
			dlService := doctorleaves.NewService(dlRepo, db)
			dlHandler := doctorleaves.NewHandler(dlService)
			doctorleaves.RegisterRoutes(sharedReadGroup(pagesettings.PageDoctors,
				pagesettings.PageAppointments), dlHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)
			patientRepo := patients.NewRepository(db)
			patientService := patients.NewService(patientRepo)
			patientHandler := patients.NewHandler(patientService)
			patientHandler.SetAuditRecorder(auditRecorder)
			patientHandler.SetUploadDir(uploadDir)
			patientHandler.SetWebSocketHub(wsHub)
			patients.RegisterRoutes(sharedReadGroup(pagesettings.PagePatients,
				pagesettings.PageAppointments, pagesettings.PageOPD, pagesettings.PageConsultations,
				pagesettings.PagePrescriptions, pagesettings.PageReferrals, pagesettings.PageTreatmentPlans,
				pagesettings.PageIPD, pagesettings.PageLaboratory, pagesettings.PageBilling),
				patientHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			docRepo := patientdocs.NewRepository(db)
			docService := patientdocs.NewService(docRepo)
			docHandler := patientdocs.NewHandler(docService)
			docHandler.SetAuditRecorder(auditRecorder)
			docHandler.SetUploadDir(uploadDir)
			patientdocs.RegisterRoutes(moduleGroup(pagesettings.PagePatients), docHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			apptRepo := appointments.NewRepository(db, patientRepo)
			notifRepo := notifications.NewRepository(db)
			notifService := notifications.NewService(notifRepo, db)
			apptService := appointments.NewService(apptRepo)
			apptHandler := appointments.NewHandler(apptService)
			apptHandler.SetAuditRecorder(auditRecorder)
			apptHandler.SetWebSocketHub(wsHub)
			apptHandler.SetNotificationService(notifService)
			appointments.RegisterRoutes(moduleGroup(pagesettings.PageAppointments), apptHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			publicGroup := apiV1.Group("/public")
			{
				publicGroup.POST("/appointments", pageGuard.RequireAny(pagesettings.PageOnlineBooking), apptHandler.PublicCreate)
				publicGroup.GET("/slots", pageGuard.RequireAny(pagesettings.PageOnlineBooking), apptHandler.Slots)
			}

			dashboardRepo := dashboard.NewRepository(db)
			dashboardService := dashboard.NewService(dashboardRepo)
			dashboardHandler := dashboard.NewHandler(dashboardService)
			dashboard.RegisterRoutes(moduleGroup(pagesettings.PageDashboard), dashboardHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			encounterRepo := encounters.NewRepository(db)
			encounterService := encounters.NewService(encounterRepo)
			encounterHandler := encounters.NewHandler(encounterService)
			encounterHandler.SetAuditRecorder(auditRecorder)
			encounterHandler.SetWebSocketHub(wsHub)
			encounters.RegisterRoutes(sharedReadGroup(pagesettings.PageOPD,
				pagesettings.PageTokenBoard, pagesettings.PageConsultations, pagesettings.PagePrescriptions),
				encounterHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			consultationRepo := consultations.NewRepository(db)
			consultationService := consultations.NewService(consultationRepo)
			consultationHandler := consultations.NewHandler(consultationService)
			consultationHandler.SetAuditRecorder(auditRecorder)
			consultations.RegisterRoutes(moduleGroup(pagesettings.PageConsultations), consultationHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			prescriptionRepo := prescriptions.NewRepository(db)
			prescriptionService := prescriptions.NewService(prescriptionRepo)
			prescriptionHandler := prescriptions.NewHandler(prescriptionService)
			prescriptionHandler.SetAuditRecorder(auditRecorder)
			prescriptions.RegisterRoutes(staffGroup, prescriptionHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware, pageGuard.RequireAny)

			timelineRepo := timeline.NewRepository(db)
			timelineService := timeline.NewService(timelineRepo)
			timelineHandler := timeline.NewHandler(timelineService)

			notifHandler := notifications.NewHandler(notifService)

			timeline.RegisterRoutes(moduleGroup(pagesettings.PagePatients), timelineHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			notifications.RegisterRoutes(moduleGroup(pagesettings.PagePatients), notifHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			referralRepo := referrals.NewRepository(db)
			referralService := referrals.NewService(referralRepo)
			referralHandler := referrals.NewHandler(referralService)
			referralHandler.SetAuditRecorder(auditRecorder)
			referralHandler.SetUploadDir(uploadDir)
			referralHandler.SetWebSocketHub(wsHub)
			referralHandler.SetNotificationService(notifService)
			referrals.RegisterRoutes(moduleGroup(pagesettings.PageReferrals), referralHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			treatmentRepo := treatments.NewRepository(db)
			treatmentService := treatments.NewService(treatmentRepo)
			treatmentHandler := treatments.NewHandler(treatmentService)
			treatmentHandler.SetAuditRecorder(auditRecorder)
			treatments.RegisterRoutes(staffGroup, treatmentHandler, authMiddleware, permissionMiddleware, pageGuard.RequireAny)

			publicHandler := public.NewHandler(deptService, doctorService, treatmentService)
			public.RegisterRoutes(apiV1.Group("/public"), publicHandler)

			pharmacyRepo := pharmacy.NewRepository(db)
			pharmacyService := pharmacy.NewService(pharmacyRepo)
			pharmacyHandler := pharmacy.NewHandler(pharmacyService)
			pharmacyHandler.SetAuditRecorder(auditRecorder)
			pharmacy.RegisterRoutes(moduleGroup(pagesettings.PagePharmacy), pharmacyHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			billingRepo := billing.NewRepository(db)
			billingService := billing.NewService(billingRepo)
			billingHandler := billing.NewHandler(billingService)
			billingHandler.SetAuditRecorder(auditRecorder)
			billingHandler.SetWebSocketHub(wsHub)
			billing.RegisterRoutes(moduleGroup(pagesettings.PageBilling), billingHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			auditHandler := audit.NewHandler(auditService)
			audit.RegisterRoutes(moduleGroup(pagesettings.PageAuditLogs), auditHandler, authMiddleware, permissionMiddleware)

			userRepo := users.NewRepository(db)
			userService := users.NewService(userRepo)
			userHandler := users.NewHandler(userService)
			userHandler.SetAuditRecorder(auditRecorder)
			users.RegisterRoutes(moduleGroup(pagesettings.PageStaffUsers), userHandler, authMiddleware, permissionMiddleware)

			roleRepo := roles.NewRepository(db)
			roleService := roles.NewService(roleRepo)
			roleHandler := roles.NewHandler(roleService)
			roleHandler.SetAuditRecorder(auditRecorder)
			roles.RegisterRoutes(moduleGroup(pagesettings.PageRoles), roleHandler, authMiddleware, permissionMiddleware)

			portalRepo := portal.NewRepository(db)
			portalService := portal.NewService(portalRepo, jwtManager, blacklist)
			portalHandler := portal.NewHandler(portalService)
			portal.RegisterRoutesWithLimiter(apiV1, portalHandler, authMiddleware, portalLoginLimiter, pageGuard.RequireAny)

			// Staff-assisted portal password set/reset for a patient — used at
			// registration or when a patient forgets their password.
			staffPortalGroup := staffGroup.Group("")
			staffPortalGroup.POST("/portal/patients/:id/password", permissionMiddleware.RequirePermission(models.PermPatientUpdate), portalHandler.StaffSetPassword)

			ipdRepo := ipd.NewRepository(db)
			ipdService := ipd.NewService(ipdRepo)
			ipdHandler := ipd.NewHandler(ipdService)
			ipdHandler.SetAuditRecorder(auditRecorder)
			ipdHandler.SetWebSocketHub(wsHub)
			ipd.RegisterRoutes(staffGroup, ipdHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware, pageGuard.RequireAny)

			ipdmedRepo := ipdmed.NewRepository(db)
			ipdmedService := ipdmed.NewService(ipdmedRepo)
			ipdmedHandler := ipdmed.NewHandler(ipdmedService)
			ipdmedHandler.SetAuditRecorder(auditRecorder)
			ipdmedHandler.SetWebSocketHub(wsHub)
			ipdmedHandler.SetUploadDir(uploadDir)
			ipdmed.RegisterRoutes(staffGroup, ipdmedHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware, pageGuard.RequireAny)

			// Printable hospital forms (OPD slip, indoor case file, vital
			// chart, indoor progress, case history, consultation note,
			// discharge slip). Documents are rendered from authorised,
			// saved records only.
			printHandler := printdocs.NewHandler(encounterService, ipdService, consultationService)
			printHandler.SetAuditRecorder(auditRecorder)
			printdocs.RegisterRoutes(staffGroup, printHandler, authMiddleware.RequireAuth(), permissionMiddleware.RequirePermission, dataScopeMiddleware, pageGuard.RequireAny)

			reportsRepo := reports.NewRepository(db)
			reportsService := reports.NewService(reportsRepo)
			reportsHandler := reports.NewHandler(reportsService)
			reports.RegisterRoutes(moduleGroup(pagesettings.PageReports), reportsHandler, authMiddleware, permissionMiddleware)

			labRepo := lab.NewRepository(db)
			labService := lab.NewService(labRepo)
			labHandler := lab.NewHandler(labService)
			labHandler.SetAuditRecorder(auditRecorder)
			lab.RegisterRoutes(moduleGroup(pagesettings.PageLaboratory), labHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			dietRepo := diet.NewRepository(db)
			dietService := diet.NewService(dietRepo, db)
			printHandler.SetDietReader(dietService)
			dietHandler := diet.NewHandler(dietService)
			dietHandler.SetAuditRecorder(auditRecorder)
			diet.RegisterRoutes(moduleGroup(pagesettings.PageDiet), dietHandler, authMiddleware, permissionMiddleware, dataScopeMiddleware)

			// Automatic daily meal generation (Asia/Kolkata, configurable time).
			go diet.NewScheduler(dietService, cfg.MealAutoGen, cfg.MealGenTime).Run(context.Background())

			uploadsHandler := uploads.NewHandler(uploadDir)
			uploads.RegisterRoutes(staffGroup, uploadsHandler, authMiddleware, permissionMiddleware, pageGuard.RequireAny)

			recordsRepo := records.NewRepository(db)
			recordsService := records.NewService(recordsRepo, db)
			recordsHandler := records.NewHandler(recordsService)
			records.RegisterRoutes(staffGroup, recordsHandler, authMiddleware, permissionMiddleware)

			staffGroup.GET("/search",
				pageGuard.RequireAny(pagesettings.PagePatients, pagesettings.PageReferrals, pagesettings.PageBilling),
				authMiddleware.RequireAuth(),
				permissionMiddleware.RequirePermission(models.PermPatientView),
				dataScopeMiddleware,
				func(c *gin.Context) {
					q := c.Query("q")
					if q == "" {
						utils.Success(c, 200, "ok", gin.H{"patients": []interface{}{}, "referrals": []interface{}{}, "bills": []interface{}{}})
						return
					}
					like := "%" + q + "%"

					// Every result set is filtered with the same patient-level
					// access policy used by /patients. The old raw queries used
					// a non-existent p.patient_id column and silently dropped
					// all results for doctors.
					var scope *models.DataScope
					if raw, ok := c.Get("data_scope"); ok {
						if s, ok := raw.(*models.DataScope); ok {
							scope = s
						}
					}
					failSearch := func(err error) {
						log.Printf("global search query failed: %v", err)
						utils.Fail(c, http.StatusInternalServerError, "search failed")
					}

					type PatientResult struct {
						ID       string `json:"id"`
						UHID     string `json:"uh_id"`
						FullName string `json:"full_name"`
						Mobile   string `json:"mobile"`
						Gender   string `json:"gender"`
					}
					var patResults []PatientResult
					if pageSettingsService.IsEnabled(pagesettings.PagePatients) {
						query := access.ApplyPatientAccess(
							db.Table("patients p").
								Select("p.id, p.uh_id, p.full_name, p.mobile, p.gender").
								Where("p.deleted_at IS NULL AND (p.full_name ILIKE ? OR p.mobile ILIKE ? OR p.uh_id ILIKE ?)", like, like, like),
							scope, "p.id")
						if err := query.Limit(10).Scan(&patResults).Error; err != nil {
							failSearch(err)
							return
						}
					}

					type ReferralResult struct {
						ID          string `json:"id"`
						PatientID   string `json:"patient_id"`
						PatientName string `json:"patient_name"`
						Department  string `json:"from_department_name"`
						Status      string `json:"status"`
						CreatedAt   string `json:"created_at"`
					}
					var refResults []ReferralResult
					if pageSettingsService.IsEnabled(pagesettings.PageReferrals) {
						query := access.ApplyPatientAccess(
							db.Table("referrals r").
								Select("r.id, r.patient_id, COALESCE(p.full_name,'') AS patient_name, COALESCE(d.name,'') AS from_department_name, r.status, r.created_at::text AS created_at").
								Joins("LEFT JOIN patients p ON p.id = r.patient_id").
								Joins("LEFT JOIN departments d ON d.id = r.from_department_id").
								Where("r.deleted_at IS NULL AND (p.full_name ILIKE ? OR r.referral_no ILIKE ?)", like, like),
							scope, "r.patient_id")
						if err := query.Limit(10).Scan(&refResults).Error; err != nil {
							failSearch(err)
							return
						}
					}

					type BillResult struct {
						ID          string  `json:"id"`
						BillNo      string  `json:"bill_no"`
						PatientID   string  `json:"patient_id"`
						PatientName string  `json:"patient_name"`
						Total       float64 `json:"total_amount"`
						Status      string  `json:"status"`
					}
					var billResults []BillResult
					if pageSettingsService.IsEnabled(pagesettings.PageBilling) {
						query := access.ApplyPatientAccess(
							db.Table("bills b").
								Select("b.id, b.bill_no, b.patient_id, COALESCE(p.full_name,'') AS patient_name, b.total_amount, b.status").
								Joins("LEFT JOIN patients p ON p.id = b.patient_id").
								Where("b.deleted_at IS NULL AND (b.bill_no ILIKE ? OR p.full_name ILIKE ?)", like, like),
							scope, "b.patient_id")
						if err := query.Limit(10).Scan(&billResults).Error; err != nil {
							failSearch(err)
							return
						}
					}

					utils.Success(c, 200, "ok", gin.H{"patients": patResults, "referrals": refResults, "bills": billResults})
				})
		} // staffGroup
	}

	log.Printf("AHMS backend listening on :%s (env=%s)", cfg.ServerPort, cfg.AppEnv)
	if err := router.Run(":" + cfg.ServerPort); err != nil {
		log.Fatalf("server failed to start: %v", err)
	}
}
