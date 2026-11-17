package portal

import (
	"errors"
	"net/http"

	"github.com/ahms/backend/internal/prescriptions"
	"github.com/ahms/backend/internal/printdocs"
	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// Handler wires HTTP requests to the portal Service.
type Handler struct {
	service Service
}

// NewHandler builds a Handler.
func NewHandler(service Service) *Handler {
	return &Handler{service: service}
}

func patientIDFrom(c *gin.Context) uuid.UUID {
	id, err := uuid.Parse(c.GetString("user_id"))
	if err != nil {
		return uuid.Nil
	}
	return id
}

// Login godoc
// @Summary      Patient login with UHID, mobile and password
// @Description  Patients must set a portal password once (via /portal/activate or reception), then log in with UHID + mobile + password.
// @Tags         portal
// @Accept       json
// @Produce      json
// @Param        request body PatientLoginRequest true "Credentials"
// @Success      200 {object} utils.APIResponse{data=LoginResponse}
// @Failure      400 {object} utils.APIResponse
// @Failure      401 {object} utils.APIResponse
// @Failure      403 {object} utils.APIResponse
// @Router       /portal/login [post]
func (h *Handler) Login(c *gin.Context) {
	var req PatientLoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	result, err := h.service.Login(req.UHID, req.Mobile, req.Password)
	if err != nil {
		switch {
		case errors.Is(err, ErrInvalidCredentials):
			utils.Fail(c, http.StatusUnauthorized, "invalid UHID, mobile number or password")
		case errors.Is(err, ErrNotActivated):
			utils.Fail(c, http.StatusForbidden, "portal account not activated — set a portal password first")
		default:
			utils.Fail(c, http.StatusInternalServerError, "login failed, please try again")
		}
		return
	}
	utils.SetPortalAuthCookies(c, result.AccessToken, result.RefreshToken, 3600, 7*24*3600)
	utils.Success(c, http.StatusOK, "login successful", result)
}

// Activate godoc
// @Summary      Set a portal password (first-time activation)
// @Tags         portal
// @Accept       json
// @Produce      json
// @Param        request body ActivateRequest true "Activation"
// @Success      200 {object} utils.APIResponse{data=LoginResponse}
// @Failure      400 {object} utils.APIResponse
// @Failure      409 {object} utils.APIResponse
// @Router       /portal/activate [post]
func (h *Handler) Activate(c *gin.Context) {
	var req ActivateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	result, err := h.service.Activate(req.UHID, req.Mobile, req.Password)
	if err != nil {
		switch {
		case errors.Is(err, ErrInvalidCredentials):
			utils.Fail(c, http.StatusUnauthorized, "invalid UHID or mobile number")
		case errors.Is(err, ErrWeakPassword):
			utils.Fail(c, http.StatusBadRequest, "password must be at least 8 characters, include a letter and a digit, and must not be a common password")
		case errors.Is(err, ErrAlreadyActivated):
			utils.Fail(c, http.StatusConflict, "portal password already set — use the sign-in form")
		default:
			utils.Fail(c, http.StatusInternalServerError, "activation failed, please try again")
		}
		return
	}
	utils.SetPortalAuthCookies(c, result.AccessToken, result.RefreshToken, 3600, 7*24*3600)
	utils.Success(c, http.StatusOK, "portal password set", result)
}

// StaffSetPassword godoc
// @Summary      Set or reset a patient's portal password (reception/admin)
// @Description  Reception or admin can set a one-time portal password for a patient. Requires patient.update permission. If the patient already has one, it is replaced. A password of at least 8 characters (letter + digit) is required. Audited.
// @Tags         portal
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        id path string true "Patient ID"
// @Param        request body SetStaffPasswordRequest true "New password"
// @Success      200 {object} utils.APIResponse
// @Failure      400 {object} utils.APIResponse
// @Failure      404 {object} utils.APIResponse
// @Router       /portal/patients/{id}/password [post]
func (h *Handler) StaffSetPassword(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid patient id")
		return
	}
	var req SetStaffPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	if err := h.service.StaffSetPassword(id, req.Password); err != nil {
		if errors.Is(err, ErrWeakPassword) {
			utils.Fail(c, http.StatusBadRequest, "password must be at least 8 characters, include a letter and a digit, and must not be a common password")
			return
		}
		if errors.Is(err, ErrNotFound) {
			utils.Fail(c, http.StatusNotFound, "patient not found")
			return
		}
		utils.Fail(c, http.StatusInternalServerError, "failed to set portal password")
		return
	}
	utils.Success(c, http.StatusOK, "portal password set", nil)
}

// Logout godoc
// @Summary      Log out of the current portal session
// @Description  Revokes the refresh token. The access token remains valid until its short expiry, which is normal for stateless sessions.
// @Tags         portal
// @Produce      json
// @Security     BearerAuth
// @Param        request body object false "Optional {refresh_token}"
// @Success      200 {object} utils.APIResponse
// @Router       /portal/logout [post]
func (h *Handler) Logout(c *gin.Context) {
	var req struct {
		RefreshToken string `json:"refresh_token"`
	}
	_ = c.ShouldBindJSON(&req)
	header := c.GetHeader("Authorization")
	accessToken := ""
	if header != "" && len(header) > 7 {
		accessToken = header[7:]
	} else if v, err := c.Cookie("ahms_portal_access"); err == nil {
		accessToken = v
	}
	h.service.Logout(accessToken, req.RefreshToken)
	utils.ClearPortalAuthCookies(c)
	utils.Success(c, http.StatusOK, "logged out successfully", nil)
}

// Profile godoc
// @Summary      Get the logged-in patient's profile
// @Tags         portal
// @Produce      json
// @Security     BearerAuth
// @Success      200 {object} utils.APIResponse{data=ProfileResponse}
// @Router       /portal/profile [get]
func (h *Handler) Profile(c *gin.Context) {
	profile, err := h.service.Profile(patientIDFrom(c))
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "patient not found")
		return
	}
	utils.Success(c, http.StatusOK, "profile fetched", profile)
}

// Appointments godoc
// @Summary      List the patient's own appointments
// @Tags         portal
// @Produce      json
// @Security     BearerAuth
// @Success      200 {object} utils.APIResponse{data=[]PortalAppointmentResponse}
// @Router       /portal/appointments [get]
func (h *Handler) Appointments(c *gin.Context) {
	list, err := h.service.Appointments(patientIDFrom(c))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch appointments")
		return
	}
	utils.Success(c, http.StatusOK, "appointments fetched", list)
}

// BookAppointment godoc
// @Summary      Book an appointment for yourself
// @Tags         portal
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        request body BookAppointmentRequest true "Appointment"
// @Success      201 {object} utils.APIResponse{data=PortalAppointmentResponse}
// @Failure      400 {object} utils.APIResponse
// @Router       /portal/appointments [post]
func (h *Handler) BookAppointment(c *gin.Context) {
	var req BookAppointmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	appt, err := h.service.BookAppointment(patientIDFrom(c), req)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusCreated, "appointment booked", appt)
}

// Prescriptions godoc
// @Summary      List the patient's own prescriptions (with dispensed status)
// @Tags         portal
// @Produce      json
// @Security     BearerAuth
// @Success      200 {object} utils.APIResponse{data=[]PortalPrescriptionResponse}
// @Router       /portal/prescriptions [get]
func (h *Handler) Prescriptions(c *gin.Context) {
	list, err := h.service.Prescriptions(patientIDFrom(c))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch prescriptions")
		return
	}
	utils.Success(c, http.StatusOK, "prescriptions fetched", list)
}

// Bills godoc
// @Summary      List the patient's own bills with outstanding balance
// @Tags         portal
// @Produce      json
// @Security     BearerAuth
// @Success      200 {object} utils.APIResponse{data=[]PortalBillResponse}
// @Router       /portal/bills [get]
func (h *Handler) Bills(c *gin.Context) {
	list, err := h.service.Bills(patientIDFrom(c))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch bills")
		return
	}
	utils.Success(c, http.StatusOK, "bills fetched", list)
}

// PrintPrescription renders a patient-owned prescription as printable HTML.
func (h *Handler) PrintPrescription(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid prescription id")
		return
	}
	p, err := h.service.PrescriptionForPrint(patientIDFrom(c), id)
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "prescription not found")
		return
	}
	c.Header("Content-Type", "text/html; charset=utf-8")
	c.Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
	c.String(http.StatusOK, prescriptions.RenderHTML(p))
}

// PrintBill renders a patient-owned bill receipt as printable HTML.
func (h *Handler) PrintBill(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid bill id")
		return
	}
	b, err := h.service.BillForPrint(patientIDFrom(c), id)
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "bill not found")
		return
	}
	c.Header("Content-Type", "text/html; charset=utf-8")
	c.Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
	c.String(http.StatusOK, printdocs.RenderBillReceipt(b))
}

// DietCharts godoc
// @Summary      Get my prescribed IPD diet charts
// @Tags         portal
// @Security     BearerAuth
// @Router       /portal/diet [get]
func (h *Handler) DietCharts(c *gin.Context) {
	list, err := h.service.DietCharts(patientIDFrom(c))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch diet charts")
		return
	}
	utils.Success(c, http.StatusOK, "diet charts fetched", list)
}
