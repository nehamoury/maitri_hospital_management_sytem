package printdocs

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/ahms/backend/internal/audit"
	"github.com/ahms/backend/internal/diet"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/pagesettings"
	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// EncounterReader is the slice of the encounters service the print layer
// needs. It keeps the print templates on the same authorisation path as the
// API (data scope is applied inside the service).
type EncounterReader interface {
	GetByID(id uuid.UUID, scope *models.DataScope) (*models.Encounter, error)
	GetByAdmissionID(admissionID uuid.UUID, scope *models.DataScope) ([]models.Encounter, error)
}

// AdmissionReader is the slice of the IPD service the print layer needs.
type AdmissionReader interface {
	GetAdmission(id string, scope *models.DataScope) (*models.Admission, error)
}

// ConsultationReader is the slice of the consultations service the print
// layer needs.
type ConsultationReader interface {
	GetByID(id uuid.UUID, scope *models.DataScope) (*models.Consultation, error)
	GetByEncounterID(encounterID uuid.UUID, scope *models.DataScope) (*models.Consultation, error)
}

// DietReader is the slice of the diet service the print layer needs to render
// the prescribed day-wise chart on the same data-scope path as the API.
type DietReader interface {
	ListDietPlans(admissionID uuid.UUID, scope *models.DataScope) ([]diet.DietPlanResponse, error)
	GetDietPlanMenu(planID uuid.UUID, scope *models.DataScope) (*diet.DietPlanMenuResponse, error)
}

// Handler renders printable hospital forms.
type Handler struct {
	encounters    EncounterReader
	admissions    AdmissionReader
	consultations ConsultationReader
	diet          DietReader
	audit         *audit.Recorder
}

// NewHandler builds the print handler.
func NewHandler(enc EncounterReader, adm AdmissionReader, con ConsultationReader) *Handler {
	return &Handler{encounters: enc, admissions: adm, consultations: con}
}

// SetDietReader enables the printable IPD diet chart.
func (h *Handler) SetDietReader(d DietReader) { h.diet = d }

// SetAuditRecorder enables print auditing.
func (h *Handler) SetAuditRecorder(r *audit.Recorder) { h.audit = r }

// RegisterRoutes mounts the printable-document endpoints. Printing is a read
// operation, so each route reuses the view permission of the record it
// exposes — except the consultation note, which has its own seeded
// consultation.print permission.
func RegisterRoutes(rg *gin.RouterGroup, h *Handler, authMW gin.HandlerFunc, perm func(string) gin.HandlerFunc, scopeMW gin.HandlerFunc, pageGate func(...string) gin.HandlerFunc) {
	g := rg.Group("")
	g.Use(authMW)
	g.Use(scopeMW)

	// OPD slip (encounter based).
	g.GET("/encounters/:id/opd-slip", pageGate(pagesettings.PageOPD), perm(models.PermEncounterView), h.OPDSlip)

	// Indoor case file + IPD documents.
	g.GET("/admissions/:id/admission-slip", pageGate(pagesettings.PageIPD), perm(models.PermAdmissionView), h.AdmissionSlip)
	g.GET("/admissions/:id/case-file", pageGate(pagesettings.PageIPD), perm(models.PermAdmissionView), h.IndoorCaseFile)
	g.GET("/admissions/:id/vital-chart", pageGate(pagesettings.PageIPD), perm(models.PermAdmissionView), h.VitalChart)
	g.GET("/admissions/:id/progress-slip", pageGate(pagesettings.PageIPD), perm(models.PermAdmissionView), h.IndoorProgress)
	g.GET("/admissions/:id/case-history", pageGate(pagesettings.PageIPD), perm(models.PermAdmissionView), h.AdmissionCaseHistory)
	g.GET("/admissions/:id/discharge-slip", pageGate(pagesettings.PageIPD), perm(models.PermAdmissionView), h.DischargeSlip)
	g.GET("/admissions/:id/diet-chart", pageGate(pagesettings.PageIPD, pagesettings.PageDiet), perm(models.PermAdmissionView), h.DietChart)

	// Consultation documents.
	g.GET("/consultations/:id/print", pageGate(pagesettings.PageConsultations), perm(models.PermConsultationPrint), h.ConsultationNote)
	g.GET("/consultations/:id/case-history", pageGate(pagesettings.PageConsultations), perm(models.PermConsultationPrint), h.ConsultationCaseHistory)
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func scopeFrom(c *gin.Context) *models.DataScope {
	raw, ok := c.Get("data_scope")
	if !ok {
		return nil
	}
	scope, _ := raw.(*models.DataScope)
	return scope
}

func htmlOut(c *gin.Context, body string) {
	c.Header("Content-Type", "text/html; charset=utf-8")
	// Documents embed patient PHI: never let a proxy or browser cache them.
	c.Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
	c.Header("X-Content-Type-Options", "nosniff")
	c.String(http.StatusOK, body)
}

// autoPrint reports whether the caller wants the print dialog on load.
func autoPrint(c *gin.Context) bool {
	v := strings.ToLower(c.Query("autoprint"))
	return v == "1" || v == "true"
}

func (h *Handler) auditPrint(c *gin.Context, action, entity, id string) {
	if h.audit != nil {
		_ = h.audit.Log(c, action, entity, id)
	}
}

// address joins the patient's address parts, skipping blanks.
func address(p models.Patient) string {
	parts := []string{p.Address, p.City, p.District, p.State, p.Pincode}
	var kept []string
	for _, s := range parts {
		if s = strings.TrimSpace(s); s != "" {
			kept = append(kept, s)
		}
	}
	return strings.Join(kept, ", ")
}

// doctorLabel renders "Name (Qualification)" without empty parentheses.
func doctorLabel(d models.Doctor) string {
	name := strings.TrimSpace(d.User.FullName)
	if q := strings.TrimSpace(d.Qualification); q != "" && name != "" {
		return fmt.Sprintf("%s (%s)", name, q)
	}
	return name
}

// inRange reports whether t falls inside an inclusive [from,to] day window.
// Zero bounds are open. Dates come as YYYY-MM-DD query parameters.
func inRange(t time.Time, from, to string) bool {
	if from != "" {
		if f, err := time.Parse("2006-01-02", from); err == nil && t.Before(f) {
			return false
		}
	}
	if to != "" {
		if end, err := time.Parse("2006-01-02", to); err == nil && t.After(end.Add(24*time.Hour-time.Nanosecond)) {
			return false
		}
	}
	return true
}

func badRequest(c *gin.Context, msg string) { utils.Fail(c, http.StatusBadRequest, msg) }
func notFound(c *gin.Context, msg string)   { utils.Fail(c, http.StatusNotFound, msg) }
func serverError(c *gin.Context) {
	utils.Fail(c, http.StatusInternalServerError, "failed to render document")
}
