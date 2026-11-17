// Package treatments implements treatment plans, therapist assignment and
// the validated treatment-session lifecycle.
package treatments

import (
	"fmt"
	"time"

	"github.com/ahms/backend/internal/models"
)

type CustomSessionSlotRequest struct {
	Date            string `json:"date" binding:"required"`
	StartTime       string `json:"start_time" binding:"required"`
	TherapistUserID string `json:"therapist_user_id"`
	RoomID          string `json:"room_id"`
}

// CreatePlanRequest is a clinical prescription. The authenticated doctor is
// always recorded as the prescriber; callers cannot impersonate another one.
type CreatePlanRequest struct {
	PatientID               string                     `json:"patient_id" binding:"required,uuid"`
	EncounterID             string                     `json:"encounter_id"`
	ProcedureTypeID         string                     `json:"procedure_type_id" binding:"required,uuid"`
	Indication              string                     `json:"indication"`
	DoctorInstructions      string                     `json:"doctor_instructions" binding:"required"`
	Contraindications       string                     `json:"contraindications"`
	PlannedSessions         int                        `json:"planned_sessions" binding:"required,gt=0,lte=60"`
	SessionDuration         int                        `json:"session_duration_minutes" binding:"required,gt=0,lte=480"`
	Frequency               string                     `json:"frequency" binding:"required,oneof=DAILY ALTERNATE_DAY WEEKLY CUSTOM"`
	StartDate               string                     `json:"start_date" binding:"required"`
	EndDate                 string                     `json:"end_date"`
	StartTime               string                     `json:"start_time" binding:"required"`
	AssignedTherapistUserID string                     `json:"assigned_therapist_user_id"`
	DefaultRoomID           string                     `json:"default_room_id"`
	CustomSessions          []CustomSessionSlotRequest `json:"custom_sessions"`
	Notes                   string                     `json:"notes"`
}

// UpdatePlanRequest is intentionally limited to PLANNED plans and is guarded
// by both clinical permission and doctor role middleware.
type UpdatePlanRequest struct {
	Indication         *string `json:"indication"`
	DoctorInstructions *string `json:"doctor_instructions"`
	Contraindications  *string `json:"contraindications"`
	Notes              *string `json:"notes"`
	ChangeReason       string  `json:"change_reason" binding:"required"`
}

type CompletePlanRequest struct {
	FinalAssessment string `json:"final_assessment" binding:"required"`
}

type StartSessionRequest struct {
	BeforeCondition string `json:"before_condition"`
	Notes           string `json:"notes"`
}

type CompleteSessionRequest struct {
	AfterCondition string `json:"after_condition"`
	Complications  string `json:"complications"`
	Observations   string `json:"observations"`
	Duration       int    `json:"duration_minutes"`
	MaterialsUsed  string `json:"materials_used"`
	Notes          string `json:"notes"`
}

type ReasonRequest struct {
	Reason string `json:"reason" binding:"required"`
}

type AddSessionNoteRequest struct {
	Notes string `json:"notes" binding:"required"`
}

type ReassignTherapistRequest struct {
	TherapistUserID string `json:"therapist_user_id" binding:"required,uuid"`
	Reason          string `json:"reason" binding:"required"`
}

type ReassignSessionTherapistRequest struct {
	TherapistUserID string `json:"therapist_user_id" binding:"required,uuid"`
	Reason          string `json:"reason" binding:"required"`
}

type RescheduleSessionRequest struct {
	Date            string `json:"date" binding:"required"`
	StartTime       string `json:"start_time" binding:"required"`
	TherapistUserID string `json:"therapist_user_id"`
	RoomID          string `json:"room_id"`
	Reason          string `json:"reason" binding:"required"`
	RequestID       string `json:"request_id"`
}

type RequestRescheduleRequest struct {
	Reason             string `json:"reason" binding:"required"`
	PreferredDate      string `json:"preferred_date"`
	PreferredStartTime string `json:"preferred_start_time"`
}

// ProgressNoteResponse flattens one therapy session's progress notes with its
// plan and patient context, powering the physiotherapy "Progress Notes" page.
type ProgressNoteResponse struct {
	SessionID         string `json:"session_id"`
	PlanID            string `json:"plan_id"`
	PlanNo            string `json:"plan_no"`
	PatientName       string `json:"patient_name"`
	PatientUHID       string `json:"patient_uh_id"`
	ProcedureName     string `json:"procedure_name"`
	ProcedureCategory string `json:"procedure_category"`
	TherapistName     string `json:"therapist_name,omitempty"`
	SessionNumber     int    `json:"session_number"`
	SessionDate       string `json:"session_date"`
	Status            string `json:"status"`
	BeforeCondition   string `json:"before_condition,omitempty"`
	AfterCondition    string `json:"after_condition,omitempty"`
	Complications     string `json:"complications,omitempty"`
	Observations      string `json:"observations,omitempty"`
	Notes             string `json:"notes,omitempty"`
	CompletedAt       string `json:"completed_at,omitempty"`
}

func toProgressNote(p *models.TreatmentPlan, s *models.TreatmentSession) ProgressNoteResponse {
	therapist := ""
	if s.TherapistUser != nil {
		therapist = s.TherapistUser.FullName
	}
	if therapist == "" && p.AssignedTherapistUser != nil {
		therapist = p.AssignedTherapistUser.FullName
	}
	completedAt := ""
	if s.CompletedAt != nil {
		completedAt = s.CompletedAt.Format(time.RFC3339)
	}
	return ProgressNoteResponse{
		SessionID:         s.ID.String(),
		PlanID:            p.ID.String(),
		PlanNo:            p.PlanNo,
		PatientName:       p.Patient.FullName,
		PatientUHID:       p.Patient.UHID,
		ProcedureName:     p.ProcedureType.Name,
		ProcedureCategory: p.ProcedureType.Category,
		TherapistName:     therapist,
		SessionNumber:     s.SessionNumber,
		SessionDate:       s.SessionDate.Format("2006-01-02"),
		Status:            s.Status,
		BeforeCondition:   s.BeforeCondition,
		AfterCondition:    s.AfterCondition,
		Complications:     s.Complications,
		Observations:      s.Observations,
		Notes:             s.Notes,
		CompletedAt:       completedAt,
	}
}

type SessionResponse struct {
	ID                       string `json:"id"`
	PlanID                   string `json:"plan_id"`
	PatientID                string `json:"patient_id,omitempty"`
	PatientName              string `json:"patient_name,omitempty"`
	ProcedureName            string `json:"procedure_name,omitempty"`
	SessionNumber            int    `json:"session_number"`
	SessionDate              string `json:"session_date"`
	ScheduledStartTime       string `json:"scheduled_start_time,omitempty"`
	ScheduledEndTime         string `json:"scheduled_end_time,omitempty"`
	TherapistUserID          string `json:"therapist_user_id,omitempty"`
	TherapistName            string `json:"therapist_name,omitempty"`
	TherapistOverridden      bool   `json:"therapist_overridden"`
	RoomID                   string `json:"room_id,omitempty"`
	RoomName                 string `json:"room_name,omitempty"`
	Status                   string `json:"status"`
	StatusReason             string `json:"status_reason,omitempty"`
	Duration                 int    `json:"duration_minutes"`
	MaterialsUsed            string `json:"materials_used,omitempty"`
	BeforeCondition          string `json:"before_condition,omitempty"`
	AfterCondition           string `json:"after_condition,omitempty"`
	Complications            string `json:"complications,omitempty"`
	Observations             string `json:"observations,omitempty"`
	Notes                    string `json:"notes,omitempty"`
	RescheduledFromSessionID string `json:"rescheduled_from_session_id,omitempty"`
	RescheduledToSessionID   string `json:"rescheduled_to_session_id,omitempty"`
	RescheduleReason         string `json:"reschedule_reason,omitempty"`
	StartedAt                string `json:"started_at,omitempty"`
	CompletedAt              string `json:"completed_at,omitempty"`
}

type ReassignmentAuditResponse struct {
	ID                string `json:"id"`
	Scope             string `json:"scope"`
	SessionID         string `json:"session_id,omitempty"`
	FromTherapistName string `json:"from_therapist_name,omitempty"`
	ToTherapistName   string `json:"to_therapist_name,omitempty"`
	ChangedBy         string `json:"changed_by"`
	Reason            string `json:"reason"`
	EligibleSessions  int    `json:"eligible_sessions"`
	UpdatedSessions   int    `json:"updated_sessions"`
	ChangedAt         string `json:"changed_at"`
}

type PlanResponse struct {
	ID                      string                      `json:"id"`
	PlanNo                  string                      `json:"plan_no"`
	PatientID               string                      `json:"patient_id"`
	PatientName             string                      `json:"patient_name"`
	PatientUHID             string                      `json:"patient_uh_id"`
	EncounterID             string                      `json:"encounter_id,omitempty"`
	ProcedureTypeID         string                      `json:"procedure_type_id"`
	ProcedureName           string                      `json:"procedure_name"`
	ProcedureCategory       string                      `json:"procedure_category"`
	DoctorName              string                      `json:"doctor_name"`
	Indication              string                      `json:"indication"`
	DoctorInstructions      string                      `json:"doctor_instructions"`
	Contraindications       string                      `json:"contraindications,omitempty"`
	PlannedSessions         int                         `json:"planned_sessions"`
	SessionDuration         int                         `json:"session_duration_minutes"`
	Frequency               string                      `json:"frequency"`
	StartDate               string                      `json:"start_date"`
	EndDate                 string                      `json:"end_date,omitempty"`
	StartTime               string                      `json:"start_time"`
	AssignedTherapistUserID string                      `json:"assigned_therapist_user_id,omitempty"`
	TherapistName           string                      `json:"therapist_name,omitempty"`
	DefaultRoomID           string                      `json:"default_room_id,omitempty"`
	DefaultRoomName         string                      `json:"default_room_name,omitempty"`
	Status                  string                      `json:"status"`
	Notes                   string                      `json:"notes"`
	ApprovedBy              string                      `json:"approved_by,omitempty"`
	ApprovedAt              string                      `json:"approved_at,omitempty"`
	FinalAssessment         string                      `json:"final_assessment,omitempty"`
	CompletedBy             string                      `json:"completed_by,omitempty"`
	CompletedAt             string                      `json:"completed_at,omitempty"`
	CreatedAt               string                      `json:"created_at"`
	Sessions                []SessionResponse           `json:"sessions"`
	TherapistReassignments  []ReassignmentAuditResponse `json:"therapist_reassignments"`
}

type PlanListItem struct {
	ID                string `json:"id"`
	PlanNo            string `json:"plan_no"`
	PatientID         string `json:"patient_id"`
	PatientName       string `json:"patient_name"`
	PatientUHID       string `json:"patient_uh_id"`
	ProcedureName     string `json:"procedure_name"`
	ProcedureCategory string `json:"procedure_category"`
	DoctorName        string `json:"doctor_name"`
	PlannedSessions   int    `json:"planned_sessions"`
	StartDate         string `json:"start_date"`
	EndDate           string `json:"end_date,omitempty"`
	TherapistName     string `json:"therapist_name,omitempty"`
	Status            string `json:"status"`
	CreatedAt         string `json:"created_at"`
	CompletedSessions int    `json:"completed_sessions"`
}

type ProcedureTypeResponse struct {
	ID                     string `json:"id"`
	Name                   string `json:"name"`
	Category               string `json:"category"`
	Description            string `json:"description"`
	DefaultDurationMinutes int    `json:"default_duration_minutes"`
	RequiresRoom           bool   `json:"requires_room"`
	RequiredQualification  string `json:"required_qualification,omitempty"`
	IsActive               bool   `json:"is_active"`
}

type TherapistResponse struct {
	ID            string `json:"id"`
	FullName      string `json:"full_name"`
	Qualification string `json:"qualification,omitempty"`
	Designation   string `json:"designation,omitempty"`
	Eligible      bool   `json:"eligible"`
	Reason        string `json:"reason,omitempty"`
}

type RoomResponse struct {
	ID       string `json:"id"`
	Code     string `json:"code"`
	Name     string `json:"name"`
	Location string `json:"location,omitempty"`
}

type ReassignmentSlotPreview struct {
	SessionID string `json:"session_id"`
	Date      string `json:"date"`
	StartTime string `json:"start_time"`
	EndTime   string `json:"end_time"`
	Available bool   `json:"available"`
	Reason    string `json:"reason,omitempty"`
}

type ReassignmentPreviewResponse struct {
	PatientName             string                    `json:"patient_name"`
	PlanID                  string                    `json:"plan_id"`
	PlanNo                  string                    `json:"plan_no"`
	Treatment               string                    `json:"treatment"`
	CurrentTherapistID      string                    `json:"current_therapist_id,omitempty"`
	CurrentTherapistName    string                    `json:"current_therapist_name,omitempty"`
	EligiblePendingSessions int                       `json:"eligible_pending_sessions"`
	CandidateEligible       bool                      `json:"candidate_eligible"`
	CandidateReason         string                    `json:"candidate_reason,omitempty"`
	AvailableSessions       int                       `json:"available_sessions"`
	Schedule                []ReassignmentSlotPreview `json:"available_schedule"`
}

type DashboardSessionResponse struct {
	SessionResponse
	PlanNo              string `json:"plan_no"`
	PatientUHID         string `json:"patient_uh_id"`
	DoctorName          string `json:"doctor_name"`
	DoctorInstructions  string `json:"doctor_instructions"`
	Contraindications   string `json:"contraindications,omitempty"`
	RescheduleRequested bool   `json:"reschedule_requested"`
}

type SessionDashboardResponse struct {
	Today     []DashboardSessionResponse `json:"today"`
	Upcoming  []DashboardSessionResponse `json:"upcoming"`
	Completed []DashboardSessionResponse `json:"completed"`
	Cancelled []DashboardSessionResponse `json:"cancelled"`
	Missed    []DashboardSessionResponse `json:"missed"`
}

func toSessionResponse(s *models.TreatmentSession) SessionResponse {
	r := SessionResponse{
		ID: s.ID.String(), PlanID: s.PlanID.String(), SessionNumber: s.SessionNumber,
		SessionDate: s.SessionDate.Format("2006-01-02"), ScheduledStartTime: s.ScheduledStartTime,
		ScheduledEndTime: s.ScheduledEndTime, TherapistOverridden: s.TherapistOverridden,
		Status: s.Status, StatusReason: s.StatusReason, Duration: s.Duration,
		MaterialsUsed: s.MaterialsUsed, BeforeCondition: s.BeforeCondition,
		AfterCondition: s.AfterCondition, Complications: s.Complications,
		Observations: s.Observations, Notes: s.Notes, RescheduleReason: s.RescheduleReason,
	}
	if s.Plan.ID != [16]byte{} {
		r.PatientID = s.Plan.PatientID.String()
		r.PatientName = s.Plan.Patient.FullName
		r.ProcedureName = s.Plan.ProcedureType.Name
	}
	if s.TherapistUserID != nil {
		r.TherapistUserID = s.TherapistUserID.String()
	}
	if s.TherapistUser != nil {
		r.TherapistName = s.TherapistUser.FullName
	}
	if s.RoomID != nil {
		r.RoomID = s.RoomID.String()
	}
	if s.Room != nil {
		r.RoomName = s.Room.Name
	}
	if s.RescheduledFromSessionID != nil {
		r.RescheduledFromSessionID = s.RescheduledFromSessionID.String()
	}
	if s.RescheduledToSessionID != nil {
		r.RescheduledToSessionID = s.RescheduledToSessionID.String()
	}
	if s.StartedAt != nil {
		r.StartedAt = s.StartedAt.Format(time.RFC3339)
	}
	if s.CompletedAt != nil {
		r.CompletedAt = s.CompletedAt.Format(time.RFC3339)
	}
	return r
}

func therapistName(p *models.TreatmentPlan) string {
	if p.AssignedTherapistUser != nil {
		return p.AssignedTherapistUser.FullName
	}
	return ""
}

func toResponse(p *models.TreatmentPlan) PlanResponse {
	r := PlanResponse{
		ID: p.ID.String(), PlanNo: p.PlanNo, PatientID: p.PatientID.String(),
		PatientName: p.Patient.FullName, PatientUHID: p.Patient.UHID,
		ProcedureTypeID: p.ProcedureTypeID.String(), ProcedureName: p.ProcedureType.Name,
		ProcedureCategory: p.ProcedureType.Category, DoctorName: p.Doctor.User.FullName,
		Indication: p.Indication, DoctorInstructions: p.DoctorInstructions,
		Contraindications: p.Contraindications, PlannedSessions: p.PlannedSessions,
		SessionDuration: p.SessionDuration, Frequency: p.Frequency,
		StartDate: p.StartDate.Format("2006-01-02"), StartTime: p.StartTime,
		TherapistName: therapistName(p), Status: p.Status, Notes: p.Notes,
		FinalAssessment: p.FinalAssessment, CreatedAt: p.CreatedAt.Format(time.RFC3339),
		Sessions: []SessionResponse{}, TherapistReassignments: []ReassignmentAuditResponse{},
	}
	if p.EncounterID != nil {
		r.EncounterID = p.EncounterID.String()
	}
	if p.EndDate != nil {
		r.EndDate = p.EndDate.Format("2006-01-02")
	}
	if p.AssignedTherapistUserID != nil {
		r.AssignedTherapistUserID = p.AssignedTherapistUserID.String()
	}
	if p.DefaultRoomID != nil {
		r.DefaultRoomID = p.DefaultRoomID.String()
	}
	if p.DefaultRoom != nil {
		r.DefaultRoomName = p.DefaultRoom.Name
	}
	if p.ApprovedByUser != nil {
		r.ApprovedBy = p.ApprovedByUser.FullName
	}
	if p.ApprovedAt != nil {
		r.ApprovedAt = p.ApprovedAt.Format(time.RFC3339)
	}
	if p.CompletedByUser != nil {
		r.CompletedBy = p.CompletedByUser.FullName
	}
	if p.CompletedAt != nil {
		r.CompletedAt = p.CompletedAt.Format(time.RFC3339)
	}
	for i := range p.Sessions {
		r.Sessions = append(r.Sessions, toSessionResponse(&p.Sessions[i]))
	}
	for i := range p.TherapistReassignments {
		a := &p.TherapistReassignments[i]
		item := ReassignmentAuditResponse{ID: a.ID.String(), Scope: a.Scope, Reason: a.Reason,
			EligibleSessions: a.EligibleSessions, UpdatedSessions: a.UpdatedSessions,
			ChangedBy: a.ChangedByUser.FullName, ChangedAt: a.CreatedAt.Format(time.RFC3339)}
		if a.SessionID != nil {
			item.SessionID = a.SessionID.String()
		}
		if a.FromTherapist != nil {
			item.FromTherapistName = a.FromTherapist.FullName
		}
		if a.ToTherapist != nil {
			item.ToTherapistName = a.ToTherapist.FullName
		}
		r.TherapistReassignments = append(r.TherapistReassignments, item)
	}
	return r
}

func toListItem(p *models.TreatmentPlan) PlanListItem {
	r := PlanListItem{ID: p.ID.String(), PlanNo: p.PlanNo, PatientID: p.PatientID.String(),
		PatientName: p.Patient.FullName, PatientUHID: p.Patient.UHID,
		ProcedureName: p.ProcedureType.Name, ProcedureCategory: p.ProcedureType.Category,
		DoctorName: p.Doctor.User.FullName, PlannedSessions: p.PlannedSessions,
		StartDate: p.StartDate.Format("2006-01-02"), TherapistName: therapistName(p),
		Status: p.Status, CreatedAt: p.CreatedAt.Format(time.RFC3339)}
	if p.EndDate != nil {
		r.EndDate = p.EndDate.Format("2006-01-02")
	}
	for i := range p.Sessions {
		if p.Sessions[i].Status == models.SessionCompleted {
			r.CompletedSessions++
		}
	}
	return r
}

func toDashboardSession(s *models.TreatmentSession, requested bool) DashboardSessionResponse {
	return DashboardSessionResponse{
		SessionResponse: toSessionResponse(s), PlanNo: s.Plan.PlanNo,
		PatientUHID: s.Plan.Patient.UHID, DoctorName: s.Plan.Doctor.User.FullName,
		DoctorInstructions: s.Plan.DoctorInstructions,
		Contraindications:  s.Plan.Contraindications, RescheduleRequested: requested,
	}
}

func durationLabel(minutes int) string {
	return fmt.Sprintf("%d mins", minutes)
}
