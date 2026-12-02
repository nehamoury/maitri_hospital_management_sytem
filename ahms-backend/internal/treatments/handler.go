package treatments

import (
	"errors"
	"net/http"

	"time"

	"github.com/ahms/backend/internal/audit"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/printdocs"
	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type Handler struct {
	service Service
	audit   *audit.Recorder
}

func NewHandler(service Service) *Handler             { return &Handler{service: service} }
func (h *Handler) SetAuditRecorder(r *audit.Recorder) { h.audit = r }

func currentUserID(c *gin.Context) (uuid.UUID, bool) {
	v, ok := c.Get("user_id")
	if !ok {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(v.(string))
	if err != nil {
		return uuid.Nil, false
	}
	return id, true
}

func failErr(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		utils.Fail(c, http.StatusNotFound, "record not found")
	case errors.Is(err, ErrInvalidState):
		utils.Fail(c, http.StatusConflict, err.Error())
	case errors.Is(err, ErrSchedulingConflict):
		utils.Fail(c, http.StatusConflict, err.Error())
	case errors.Is(err, ErrIneligibleTherapist):
		utils.Fail(c, http.StatusUnprocessableEntity, err.Error())
	case errors.Is(err, ErrInsufficientSchedule):
		utils.Fail(c, http.StatusBadRequest, err.Error())
	case errors.Is(err, ErrUnauthorizedSession):
		utils.Fail(c, http.StatusForbidden, err.Error())
	default:
		utils.Fail(c, http.StatusBadRequest, err.Error())
	}
}

func (h *Handler) Create(c *gin.Context) {
	var req CreatePlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	plan, err := h.service.CreatePlan(req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusCreated, "treatment plan created", toResponse(plan))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.plan_create", "treatment_plan", plan.ID.String())
	}
}

func (h *Handler) List(c *gin.Context) {
	plans, err := h.service.ListPlans(ListFilter{Status: c.Query("status"), PatientID: c.Query("patient_id"), Search: c.Query("search")})
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to list plans")
		return
	}
	resp := make([]PlanListItem, 0, len(plans))
	for i := range plans {
		resp = append(resp, toListItem(&plans[i]))
	}
	utils.Success(c, http.StatusOK, "treatment plans fetched", resp)
}

func (h *Handler) Get(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid plan id")
		return
	}
	plan, err := h.service.GetPlan(id)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "plan fetched", toResponse(plan))
}

func (h *Handler) Print(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid plan id")
		return
	}
	plan, err := h.service.GetPlan(id)
	if err != nil {
		failErr(c, err)
		return
	}
	c.Header("Content-Type", "text/html; charset=utf-8")
	c.Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
	c.String(http.StatusOK, printdocs.RenderTreatmentPlan(plan))
}

func (h *Handler) Update(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid plan id")
		return
	}
	var req UpdatePlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	plan, err := h.service.UpdatePlan(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "plan updated", toResponse(plan))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.plan_update", "treatment_plan", id.String())
	}
}

func (h *Handler) Approve(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid plan id")
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	plan, err := h.service.ApprovePlan(id, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "plan approved", toResponse(plan))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.plan_approve", "treatment_plan", id.String())
	}
}

func (h *Handler) Cancel(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid plan id")
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	var body struct {
		Reason string `json:"reason"`
	}
	_ = c.ShouldBindJSON(&body)
	plan, err := h.service.CancelPlan(id, userID, body.Reason)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "plan cancelled", toResponse(plan))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.plan_cancel", "treatment_plan", id.String())
	}
}

func (h *Handler) Complete(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid plan id")
		return
	}
	var req CompletePlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	plan, err := h.service.CompletePlan(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "plan completed", toResponse(plan))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.plan_complete", "treatment_plan", id.String())
	}
}

func (h *Handler) ProcedureTypes(c *gin.Context) {
	types, err := h.service.ListProcedureTypes()
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to list procedure types")
		return
	}
	resp := make([]ProcedureTypeResponse, 0, len(types))
	for i := range types {
		t := &types[i]
		resp = append(resp, ProcedureTypeResponse{
			ID: t.ID.String(), Name: t.Name, Category: t.Category, Description: t.Description,
			DefaultDurationMinutes: t.DefaultDurationMins, RequiresRoom: t.RequiresRoom,
			RequiredQualification: t.RequiredQualification, IsActive: t.IsActive,
		})
	}
	utils.Success(c, http.StatusOK, "procedure types fetched", resp)
}

func (h *Handler) Therapists(c *gin.Context) {
	var procedureID *uuid.UUID
	if v := c.Query("procedure_type_id"); v != "" {
		id, err := uuid.Parse(v)
		if err != nil {
			utils.Fail(c, http.StatusBadRequest, "invalid procedure type id")
			return
		}
		procedureID = &id
	}
	users, err := h.service.ListTherapists(procedureID)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to list therapists")
		return
	}
	utils.Success(c, http.StatusOK, "therapists fetched", users)
}

func (h *Handler) Rooms(c *gin.Context) {
	rooms, err := h.service.ListRooms()
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to list rooms")
		return
	}
	resp := make([]RoomResponse, 0, len(rooms))
	for i := range rooms {
		r := &rooms[i]
		resp = append(resp, RoomResponse{ID: r.ID.String(), Code: r.Code, Name: r.Name, Location: r.Location})
	}
	utils.Success(c, http.StatusOK, "rooms fetched", resp)
}

func (h *Handler) Holidays(c *gin.Context) {
	start := time.Now()
	end := start.AddDate(0, 1, 0)
	if v := c.Query("start"); v != "" {
		if d, err := time.Parse("2006-01-02", v); err == nil {
			start = d
		}
	}
	if v := c.Query("end"); v != "" {
		if d, err := time.Parse("2006-01-02", v); err == nil {
			end = d
		}
	}
	holidays, err := h.service.ListHolidays(start, end)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to list holidays")
		return
	}
	utils.Success(c, http.StatusOK, "holidays fetched", holidays)
}

// ProgressNotes godoc
// @Summary      List therapist progress notes
// @Description  Flattens sessions carrying clinical notes (before/after condition, observations, complications, free-text notes) with their plan and patient context.
// @Tags         treatments
// @Produce      json
// @Security     BearerAuth
// @Param        search query string false "Search by patient name or UHID"
// @Success      200 {object} utils.APIResponse{data=[]ProgressNoteResponse}
// @Router       /treatment-sessions/notes [get]
func (h *Handler) ProgressNotes(c *gin.Context) {
	notes, err := h.service.ListProgressNotes(c.Query("search"))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch progress notes")
		return
	}
	utils.Success(c, http.StatusOK, "progress notes fetched", notes)
}

func (h *Handler) TodaySessions(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	var filter *uuid.UUID
	if !h.isPrivilegedRole(c) {
		filter = &userID
	}
	plans, err := h.service.TodaySessions(filter)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch today's sessions")
		return
	}
	// The PT Sessions page renders each plan's sessions inline, so send the
	// full plan (including sessions) rather than the list summary.
	resp := make([]PlanResponse, 0, len(plans))
	for i := range plans {
		resp = append(resp, toResponse(&plans[i]))
	}
	utils.Success(c, http.StatusOK, "today's sessions fetched", resp)
}

func (h *Handler) TherapistDashboard(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	privileged := h.isPrivilegedRole(c)
	var requested *uuid.UUID
	if v := c.Query("therapist_user_id"); v != "" {
		id, err := uuid.Parse(v)
		if err != nil {
			utils.Fail(c, http.StatusBadRequest, "invalid therapist id")
			return
		}
		requested = &id
	}
	resp, err := h.service.TherapistDashboard(userID, requested, privileged)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "therapist dashboard fetched", resp)
}

func (h *Handler) isPrivilegedRole(c *gin.Context) bool {
	role, _ := c.Get("role_name")
	r := role.(string)
	return r == models.RoleSuperAdmin || r == models.RoleHospitalAdmin || r == models.RolePanchakarmaDoctor || r == models.RoleDoctor || r == models.RoleNurse
}

func (h *Handler) StartSession(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid session id")
		return
	}
	var req StartSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	session, err := h.service.StartSession(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "session started", toSessionResponse(session))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.session_start", "treatment_session", id.String())
	}
}

func (h *Handler) CompleteSession(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid session id")
		return
	}
	var req CompleteSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	session, err := h.service.CompleteSession(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "session completed", toSessionResponse(session))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.session_complete", "treatment_session", id.String())
	}
}

func (h *Handler) NoShow(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid session id")
		return
	}
	var req ReasonRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	session, err := h.service.NoShowSession(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "patient marked absent", toSessionResponse(session))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.session_no_show", "treatment_session", id.String())
	}
}

func (h *Handler) CancelSession(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid session id")
		return
	}
	var req ReasonRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	session, err := h.service.CancelSession(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "session cancelled", toSessionResponse(session))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.session_cancel", "treatment_session", id.String())
	}
}

func (h *Handler) AddNote(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid session id")
		return
	}
	var req AddSessionNoteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	session, err := h.service.AddSessionNote(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "note added", toSessionResponse(session))
}

func (h *Handler) Reschedule(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid session id")
		return
	}
	var req RescheduleSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	session, err := h.service.RescheduleSession(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "session rescheduled", toSessionResponse(session))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.session_reschedule", "treatment_session", id.String())
	}
}

func (h *Handler) RequestReschedule(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid session id")
		return
	}
	var req RequestRescheduleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	request, err := h.service.RequestReschedule(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusCreated, "reschedule requested", request)
}

func (h *Handler) ReviewReschedule(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request id")
		return
	}
	var body struct {
		Status      string `json:"status" binding:"required"`
		ReviewNotes string `json:"review_notes"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	if err := h.service.ReviewRescheduleRequest(id, body.Status, body.ReviewNotes, userID); err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "reschedule request reviewed", nil)
}

func (h *Handler) ReassignTherapistPreview(c *gin.Context) {
	planID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid plan id")
		return
	}
	candidateID, err := uuid.Parse(c.Query("therapist_user_id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid therapist id")
		return
	}
	resp, err := h.service.PreviewReassignTherapist(planID, candidateID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "reassignment preview", resp)
}

func (h *Handler) ReassignTherapist(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid plan id")
		return
	}
	var req ReassignTherapistRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	plan, err := h.service.ReassignTherapist(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "therapist reassigned", toResponse(plan))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.therapist_reassign", "treatment_plan", id.String())
	}
}

func (h *Handler) ReassignSessionTherapist(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid session id")
		return
	}
	var req ReassignSessionTherapistRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	userID, ok := currentUserID(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid user identity")
		return
	}
	session, err := h.service.ReassignSessionTherapist(id, req, userID)
	if err != nil {
		failErr(c, err)
		return
	}
	utils.Success(c, http.StatusOK, "session therapist updated", toSessionResponse(session))
	if h.audit != nil {
		_ = h.audit.Log(c, "treatment.session_therapist_reassign", "treatment_session", id.String())
	}
}
