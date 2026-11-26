package doctorleaves

import (
	"net/http"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type Handler struct {
	service Service
}

func NewHandler(service Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) SetAuditRecorder(_ interface{}) {}

func userIDFrom(c *gin.Context) (uuid.UUID, bool) {
	raw, _ := c.Get("user_id")
	s, ok := raw.(string)
	if !ok {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(s)
	if err != nil {
		return uuid.Nil, false
	}
	return id, true
}

// scopeDoctorID returns the doctor id bound to the authenticated user by the
// DataScope middleware. It is only non-nil for doctor-type roles, which is
// how every handler tells "doctor acting on self" apart from "admin acting
// on any doctor".
func scopeDoctorID(c *gin.Context) *uuid.UUID {
	raw, ok := c.Get("data_scope")
	if !ok {
		return nil
	}
	scope, ok := raw.(*models.DataScope)
	if !ok || scope == nil {
		return nil
	}
	return scope.DoctorID
}

// effectiveDoctorID rewrites a caller-supplied doctor id to the authenticated
// doctor's own id whenever the request is doctor-scoped. A doctor can never
// act on another doctor's data, regardless of what the frontend sends.
func effectiveDoctorID(c *gin.Context, requested string) string {
	if self := scopeDoctorID(c); self != nil {
		return self.String()
	}
	return requested
}

func scheduleToResp(s models.DoctorSchedule) ScheduleResponse {
	return ScheduleResponse{
		ID:        s.ID.String(),
		DoctorID:  s.DoctorID.String(),
		Weekday:   s.Weekday,
		StartTime: s.StartTime,
		EndTime:   s.EndTime,
		IsActive:  s.IsActive,
	}
}

func leaveToResp(l models.DoctorLeave) LeaveResponse {
	resp := LeaveResponse{
		ID:              l.ID.String(),
		DoctorID:        l.DoctorID.String(),
		LeaveType:       l.LeaveType,
		FromDate:        l.FromDate.Format("2006-01-02"),
		ToDate:          l.ToDate.Format("2006-01-02"),
		Reason:          l.Reason,
		Status:          l.Status,
		RejectedReason:  l.RejectedReason,
		CreatedAt:       l.CreatedAt.Format(time.RFC3339),
	}
	if l.Doctor.ID != uuid.Nil {
		resp.DoctorName = l.Doctor.User.FullName
	}
	if l.AppliedByUserID != nil {
		v := l.AppliedByUserID.String()
		resp.AppliedByUserID = &v
	}
	if l.ApprovedByUserID != nil {
		v := l.ApprovedByUserID.String()
		resp.ApprovedByUserID = &v
	}
	if l.ApprovedByUser != nil {
		resp.ApprovedByName = l.ApprovedByUser.FullName
	}
	if l.ApprovedAt != nil {
		v := l.ApprovedAt.Format(time.RFC3339)
		resp.ApprovedAt = &v
	}
	return resp
}

// Schedules
func (h *Handler) ListSchedules(c *gin.Context) {
	rows, err := h.service.ListSchedules(effectiveDoctorID(c, c.Query("doctor_id")))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	out := make([]ScheduleResponse, 0, len(rows))
	for _, r := range rows {
		out = append(out, scheduleToResp(r))
	}
	utils.Success(c, http.StatusOK, "ok", out)
}

// MySchedule returns the authenticated doctor's own profile and weekly
// schedule. It is the only endpoint the doctor workspace needs and it never
// accepts a doctor_id from the caller.
func (h *Handler) MySchedule(c *gin.Context) {
	uid, ok := userIDFrom(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	doc, err := h.service.DoctorProfileByUserID(uid)
	if err != nil {
		utils.Fail(c, http.StatusForbidden, "doctor profile not found for this account")
		return
	}
	rows, err := h.service.ListSchedules(doc.ID.String())
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	out := make([]ScheduleResponse, 0, len(rows))
	for _, r := range rows {
		out = append(out, scheduleToResp(r))
	}
	utils.Success(c, http.StatusOK, "ok", gin.H{
		"doctor": gin.H{
			"id":              doc.ID.String(),
			"full_name":       doc.User.FullName,
			"email":           doc.User.Email,
			"department_id":   doc.DepartmentID.String(),
			"department_name": doc.Department.Name,
			"specialization":  doc.Specialization,
			"designation":     doc.Designation,
			"is_active":       doc.IsActive,
		},
		"schedules": out,
	})
}

func (h *Handler) CreateSchedule(c *gin.Context) {
	var req CreateScheduleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	if self := scopeDoctorID(c); self != nil {
		req.DoctorID = self.String()
	}
	row, err := h.service.CreateSchedule(req)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusCreated, "created", scheduleToResp(*row))
}

func (h *Handler) UpdateSchedule(c *gin.Context) {
	var req UpdateScheduleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	if self := scopeDoctorID(c); self != nil {
		row, err := h.service.GetSchedule(c.Param("id"))
		if err != nil {
			utils.Fail(c, http.StatusNotFound, "schedule not found")
			return
		}
		if row.DoctorID != *self {
			utils.Fail(c, http.StatusForbidden, "you can only edit your own schedule")
			return
		}
	}
	row, err := h.service.UpdateSchedule(c.Param("id"), req)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "updated", scheduleToResp(*row))
}

func (h *Handler) DeleteSchedule(c *gin.Context) {
	if self := scopeDoctorID(c); self != nil {
		row, err := h.service.GetSchedule(c.Param("id"))
		if err != nil {
			utils.Fail(c, http.StatusNotFound, "schedule not found")
			return
		}
		if row.DoctorID != *self {
			utils.Fail(c, http.StatusForbidden, "you can only edit your own schedule")
			return
		}
	}
	if err := h.service.DeleteSchedule(c.Param("id")); err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "deleted", nil)
}

func (h *Handler) SyncSchedules(c *gin.Context) {
	var req SyncSchedulesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	if self := scopeDoctorID(c); self != nil {
		req.DoctorID = self.String()
	}
	rows, err := h.service.SyncSchedules(req)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	out := make([]ScheduleResponse, 0, len(rows))
	for _, r := range rows {
		out = append(out, scheduleToResp(r))
	}
	utils.Success(c, http.StatusOK, "schedules synced successfully", out)
}

func (h *Handler) GetStats(c *gin.Context) {
	stats, err := h.service.GetScheduleStats(effectiveDoctorID(c, c.Query("doctor_id")))
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to get schedule stats: "+err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "ok", stats)
}

// Leaves
func (h *Handler) ListLeaves(c *gin.Context) {
	rows, err := h.service.ListLeaves(effectiveDoctorID(c, c.Query("doctor_id")), c.Query("status"), c.Query("from"), c.Query("to"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	out := make([]LeaveResponse, 0, len(rows))
	for _, r := range rows {
		out = append(out, leaveToResp(r))
	}
	utils.Success(c, http.StatusOK, "ok", out)
}

func (h *Handler) ApplyLeave(c *gin.Context) {
	var req ApplyLeaveRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	uid, ok := userIDFrom(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	// A doctor may only apply for their own leave. Admin, hospital admin and
	// reception staff may apply on behalf of any doctor.
	if roleRaw, exists := c.Get("role_name"); exists {
		if role, _ := roleRaw.(string); role == "DOCTOR" || role == "PANCHAKARMA_DOCTOR" {
			selfID, err := h.service.DoctorIDByUserID(uid)
			if err != nil {
				utils.Fail(c, http.StatusForbidden, "doctor profile not found for this account")
				return
			}
			req.DoctorID = selfID.String()
		}
	}
	row, err := h.service.ApplyLeave(req, uid)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusCreated, "created", leaveToResp(*row))
}

func (h *Handler) ApproveLeave(c *gin.Context) {
	if scopeDoctorID(c) != nil {
		utils.Fail(c, http.StatusForbidden, "doctors cannot approve leave")
		return
	}
	uid, ok := userIDFrom(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	row, err := h.service.ApproveLeave(c.Param("id"), uid)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "approved", leaveToResp(*row))
}

func (h *Handler) RejectLeave(c *gin.Context) {
	if scopeDoctorID(c) != nil {
		utils.Fail(c, http.StatusForbidden, "doctors cannot reject leave")
		return
	}
	var req RejectLeaveRequest
	_ = c.ShouldBindJSON(&req)
	uid, ok := userIDFrom(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "invalid session")
		return
	}
	row, err := h.service.RejectLeave(c.Param("id"), req.Reason, uid)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "rejected", leaveToResp(*row))
}

func (h *Handler) History(c *gin.Context) {
	rows, err := h.service.GetHistory(effectiveDoctorID(c, c.Query("doctor_id")))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	out := make([]LeaveResponse, 0, len(rows))
	for _, r := range rows {
		out = append(out, leaveToResp(r))
	}
	utils.Success(c, http.StatusOK, "ok", out)
}

func (h *Handler) Availability(c *gin.Context) {
	entries, err := h.service.Availability(effectiveDoctorID(c, c.Query("doctor_id")), c.Query("from"), c.Query("to"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "ok", entries)
}

func (h *Handler) AffectedAppointments(c *gin.Context) {
	rows, err := h.service.AffectedAppointments(effectiveDoctorID(c, c.Query("doctor_id")), c.Query("from"), c.Query("to"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "ok", rows)
}

func (h *Handler) ReassignAppointment(c *gin.Context) {
	if scopeDoctorID(c) != nil {
		utils.Fail(c, http.StatusForbidden, "doctors cannot reassign appointments")
		return
	}
	var req ReassignAppointmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid request payload: "+err.Error())
		return
	}
	row, err := h.service.ReassignAppointment(c.Param("id"), req)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	utils.Success(c, http.StatusOK, "updated", row)
}