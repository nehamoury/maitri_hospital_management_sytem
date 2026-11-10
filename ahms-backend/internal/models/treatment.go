package models

import (
	"time"

	"github.com/google/uuid"
)

// Procedure categories. Panchakarma is the first category; the engine is
// generic so future categories (PHYSIOTHERAPY, YOGA, KSHAR_SUTRA,
// AGNIKARMA, MINOR_PROCEDURES) plug in with no schema change.
const (
	ProcedureCategoryPanchakarma = "PANCHAKARMA"
)

// Treatment plan lifecycle. A plan is created by a doctor, approved by a
// Panchakarma doctor, executed via sessions, and finally completed with a
// doctor's final assessment.
const (
	TreatmentPlanned    = "PLANNED"
	TreatmentApproved   = "APPROVED"
	TreatmentInProgress = "IN_PROGRESS"
	TreatmentCompleted  = "COMPLETED"
	TreatmentCancelled  = "CANCELLED"
)

// Treatment session lifecycle (authoritative). Legacy values are kept as
// aliases only for migration/backfill code paths.
const (
	SessionScheduled   = "SCHEDULED"
	SessionConfirmed   = "CONFIRMED"
	SessionInProgress  = "IN_PROGRESS"
	SessionCompleted   = "COMPLETED"
	SessionCancelled   = "CANCELLED"
	SessionNoShow      = "NO_SHOW"
	SessionRescheduled = "RESCHEDULED"
	// Legacy (migrated): PENDING -> SCHEDULED, SKIPPED -> CANCELLED.
	SessionPendingLegacy = "PENDING"
	SessionSkippedLegacy = "SKIPPED"
)

// Session frequency options used when auto-generating the schedule.
const (
	FrequencyDaily        = "DAILY"
	FrequencyAlternateDay = "ALTERNATE_DAY"
	FrequencyWeekly       = "WEEKLY"
	FrequencyCustom       = "CUSTOM"
)

const (
	RescheduleRequestPending   = "PENDING"
	RescheduleRequestApproved  = "APPROVED"
	RescheduleRequestRejected  = "REJECTED"
	RescheduleRequestWithdrawn = "WITHDRAWN"
)

// ProcedureType is the master list of procedures the treatment engine can
// plan. Category keeps the engine generic (Panchakarma today, others
// later) while Name is the specific procedure (Abhyanga, Basti, ...).
type ProcedureType struct {
	BaseModel
	Name                string `gorm:"type:varchar(100);uniqueIndex;not null" json:"name"`
	Category            string `gorm:"type:varchar(50);not null;default:'PANCHAKARMA'" json:"category"`
	Description         string `gorm:"type:text" json:"description"`
	DefaultDurationMins int    `gorm:"not null;default:0" json:"default_duration_minutes"`
	RequiresRoom        bool   `gorm:"not null;default:false" json:"requires_room"`
	// RequiredQualification is an optional label matched (case-insensitively,
	// substring) against Doctor.Qualification for therapist eligibility.
	RequiredQualification string `gorm:"type:varchar(150)" json:"required_qualification,omitempty"`
	IsActive              bool   `gorm:"default:true" json:"is_active"`
}

func (ProcedureType) TableName() string { return "procedure_types" }

// TreatmentRoom is an optional therapy room/resource that can be reserved
// per session to prevent double-booking.
type TreatmentRoom struct {
	BaseModel
	Code     string `gorm:"type:varchar(30);uniqueIndex;not null" json:"code"`
	Name     string `gorm:"type:varchar(120);not null" json:"name"`
	Location string `gorm:"type:varchar(120)" json:"location,omitempty"`
	IsActive bool   `gorm:"default:true" json:"is_active"`
}

func (TreatmentRoom) TableName() string { return "treatment_rooms" }

// TreatmentHoliday blocks automatic and manual session scheduling on a
// hospital holiday. Existing sessions are never modified when a holiday is
// added later; staff must explicitly reschedule them so history is preserved.
type TreatmentHoliday struct {
	BaseModel
	HolidayDate time.Time `gorm:"type:date;not null;uniqueIndex" json:"holiday_date"`
	Name        string    `gorm:"type:varchar(150);not null" json:"name"`
	IsActive    bool      `gorm:"not null;default:true" json:"is_active"`
}

func (TreatmentHoliday) TableName() string { return "treatment_holidays" }

// TherapistAvailability is an optional weekly working window. When a
// therapist has no rows they are treated as unrestricted; once rows exist,
// every assignment must fit an active window for that weekday.
type TherapistAvailability struct {
	BaseModel
	TherapistUserID uuid.UUID `gorm:"type:uuid;not null;index:idx_therapist_weekly_availability" json:"therapist_user_id"`
	TherapistUser   User      `gorm:"foreignKey:TherapistUserID" json:"therapist_user,omitempty"`
	Weekday         int       `gorm:"not null;index:idx_therapist_weekly_availability" json:"weekday"` // 0=Sunday
	StartTime       string    `gorm:"type:varchar(5);not null" json:"start_time"`
	EndTime         string    `gorm:"type:varchar(5);not null" json:"end_time"`
	IsActive        bool      `gorm:"not null;default:true" json:"is_active"`
}

func (TherapistAvailability) TableName() string { return "therapist_availabilities" }

// TherapistTimeOff is an explicit date range during which assignments are
// blocked. Empty times mean the whole day; otherwise overlap is checked.
type TherapistTimeOff struct {
	BaseModel
	TherapistUserID uuid.UUID `gorm:"type:uuid;not null;index" json:"therapist_user_id"`
	TherapistUser   User      `gorm:"foreignKey:TherapistUserID" json:"therapist_user,omitempty"`
	StartDate       time.Time `gorm:"type:date;not null;index" json:"start_date"`
	EndDate         time.Time `gorm:"type:date;not null;index" json:"end_date"`
	StartTime       string    `gorm:"type:varchar(5)" json:"start_time,omitempty"`
	EndTime         string    `gorm:"type:varchar(5)" json:"end_time,omitempty"`
	Reason          string    `gorm:"type:text" json:"reason,omitempty"`
}

func (TherapistTimeOff) TableName() string { return "therapist_time_off" }

// TherapistProcedureEligibility explicitly verifies a therapist for a
// therapy. If a procedure has any eligibility rows, only active verified
// rows are accepted. Otherwise RequiredQualification is used as a fallback.
type TherapistProcedureEligibility struct {
	BaseModel
	TherapistUserID  uuid.UUID     `gorm:"type:uuid;not null;uniqueIndex:idx_therapist_procedure" json:"therapist_user_id"`
	TherapistUser    User          `gorm:"foreignKey:TherapistUserID" json:"therapist_user,omitempty"`
	ProcedureTypeID  uuid.UUID     `gorm:"type:uuid;not null;uniqueIndex:idx_therapist_procedure" json:"procedure_type_id"`
	ProcedureType    ProcedureType `gorm:"foreignKey:ProcedureTypeID" json:"procedure_type,omitempty"`
	IsEligible       bool          `gorm:"not null;default:true" json:"is_eligible"`
	VerifiedByUserID *uuid.UUID    `gorm:"type:uuid" json:"verified_by_user_id,omitempty"`
	VerifiedByUser   *User         `gorm:"foreignKey:VerifiedByUserID" json:"verified_by_user,omitempty"`
	Notes            string        `gorm:"type:text" json:"notes,omitempty"`
}

func (TherapistProcedureEligibility) TableName() string {
	return "therapist_procedure_eligibilities"
}

// TreatmentPlan is one patient's course of a procedure (e.g. a 7-session
// Abhyanga course). Sessions are auto-generated from the plan when it is
// created and executed by the assigned therapist.
type TreatmentPlan struct {
	BaseModel
	PlanNo string `gorm:"type:varchar(30);uniqueIndex;not null" json:"plan_no"`

	PatientID uuid.UUID `gorm:"type:uuid;not null;index" json:"patient_id"`
	Patient   Patient   `gorm:"foreignKey:PatientID" json:"patient,omitempty"`

	// EncounterID is optional; a plan can be created directly from a
	// consultation or as a standalone order.
	EncounterID *uuid.UUID `gorm:"type:uuid;index" json:"encounter_id,omitempty"`
	Encounter   *Encounter `gorm:"foreignKey:EncounterID" json:"encounter,omitempty"`

	ProcedureTypeID uuid.UUID     `gorm:"type:uuid;not null;index" json:"procedure_type_id"`
	ProcedureType   ProcedureType `gorm:"foreignKey:ProcedureTypeID" json:"procedure_type,omitempty"`

	DoctorID uuid.UUID `gorm:"type:uuid;not null" json:"doctor_id"`
	Doctor   Doctor    `gorm:"foreignKey:DoctorID" json:"doctor,omitempty"`

	Indication         string `gorm:"type:text" json:"indication"`
	DoctorInstructions string `gorm:"type:text" json:"doctor_instructions"`
	Contraindications  string `gorm:"type:text" json:"contraindications,omitempty"`
	PlannedSessions    int    `gorm:"not null" json:"planned_sessions"`
	SessionDuration    int    `gorm:"not null;default:0" json:"session_duration_minutes"`
	Frequency          string `gorm:"type:varchar(20);not null;default:'DAILY'" json:"frequency"`
	// StartTime is the default session start (HH:MM 24h) used for scheduling.
	StartTime               string         `gorm:"type:varchar(5)" json:"start_time,omitempty"`
	StartDate               time.Time      `gorm:"type:date;not null" json:"start_date"`
	EndDate                 *time.Time     `gorm:"type:date" json:"end_date,omitempty"`
	AssignedTherapistUserID *uuid.UUID     `gorm:"type:uuid;index" json:"assigned_therapist_user_id,omitempty"`
	AssignedTherapistUser   *User          `gorm:"foreignKey:AssignedTherapistUserID" json:"assigned_therapist_user,omitempty"`
	DefaultRoomID           *uuid.UUID     `gorm:"type:uuid;index" json:"default_room_id,omitempty"`
	DefaultRoom             *TreatmentRoom `gorm:"foreignKey:DefaultRoomID" json:"default_room,omitempty"`

	Status string `gorm:"type:varchar(20);not null;default:'PLANNED'" json:"status"`
	Notes  string `gorm:"type:text" json:"notes"`

	ApprovedByUserID *uuid.UUID `gorm:"type:uuid;index" json:"approved_by_user_id,omitempty"`
	ApprovedByUser   *User      `gorm:"foreignKey:ApprovedByUserID" json:"approved_by_user,omitempty"`
	ApprovedAt       *time.Time `json:"approved_at,omitempty"`

	// FinalAssessment is the doctor's completion summary after all
	// sessions finish.
	FinalAssessment   string     `gorm:"type:text" json:"final_assessment"`
	CompletedByUserID *uuid.UUID `gorm:"type:uuid;index" json:"completed_by_user_id,omitempty"`
	CompletedByUser   *User      `gorm:"foreignKey:CompletedByUserID" json:"completed_by_user,omitempty"`
	CompletedAt       *time.Time `json:"completed_at,omitempty"`

	Sessions               []TreatmentSession           `gorm:"foreignKey:PlanID" json:"sessions,omitempty"`
	TherapistReassignments []TherapistReassignmentAudit `gorm:"foreignKey:PlanID" json:"therapist_reassignments,omitempty"`
}

func (TreatmentPlan) TableName() string { return "treatment_plans" }

// TreatmentSession is one executed sitting within a plan (session 1 of 7).
// The therapist records the before/after condition and any complications.
type TreatmentSession struct {
	BaseModel
	PlanID uuid.UUID     `gorm:"type:uuid;not null;index" json:"plan_id"`
	Plan   TreatmentPlan `gorm:"foreignKey:PlanID" json:"plan,omitempty"`

	SessionNumber int `gorm:"not null" json:"session_number"`
	// ScheduleKey makes initial auto-generation idempotent. Replacement rows
	// receive a new key and may intentionally retain the clinical session no.
	ScheduleKey        string    `gorm:"type:varchar(120);uniqueIndex" json:"-"`
	SessionDate        time.Time `gorm:"type:date;not null;index" json:"session_date"`
	ScheduledStartTime string    `gorm:"type:varchar(5)" json:"scheduled_start_time,omitempty"`
	ScheduledEndTime   string    `gorm:"type:varchar(5)" json:"scheduled_end_time,omitempty"`

	TherapistUserID *uuid.UUID     `gorm:"type:uuid;index" json:"therapist_user_id,omitempty"`
	TherapistUser   *User          `gorm:"foreignKey:TherapistUserID" json:"therapist_user,omitempty"`
	RoomID          *uuid.UUID     `gorm:"type:uuid;index" json:"room_id,omitempty"`
	Room            *TreatmentRoom `gorm:"foreignKey:RoomID" json:"room,omitempty"`

	// TherapistOverridden is true when this session's therapist was explicitly
	// set via session-level reassignment (as opposed to inheriting the plan
	// default). Plan-level reassignment skips overridden sessions.
	TherapistOverridden bool `gorm:"not null;default:false" json:"therapist_overridden"`

	Status          string `gorm:"type:varchar(20);not null;default:'SCHEDULED'" json:"status"`
	Duration        int    `gorm:"not null;default:0" json:"duration_minutes"`
	MaterialsUsed   string `gorm:"type:text" json:"materials_used"`
	BeforeCondition string `gorm:"type:text" json:"before_condition"`
	AfterCondition  string `gorm:"type:text" json:"after_condition"`
	Complications   string `gorm:"type:text" json:"complications"`
	Observations    string `gorm:"type:text" json:"observations"`
	Notes           string `gorm:"type:text" json:"notes"`
	StatusReason    string `gorm:"type:text" json:"status_reason,omitempty"`

	// Reschedule linkage: when rescheduled, this row becomes RESCHEDULED and a
	// replacement session is created pointing back via RescheduledFromSessionID.
	RescheduledFromSessionID *uuid.UUID        `gorm:"type:uuid;index" json:"rescheduled_from_session_id,omitempty"`
	RescheduledFromSession   *TreatmentSession `gorm:"foreignKey:RescheduledFromSessionID" json:"rescheduled_from_session,omitempty"`
	RescheduledToSessionID   *uuid.UUID        `gorm:"type:uuid;index" json:"rescheduled_to_session_id,omitempty"`
	RescheduledToSession     *TreatmentSession `gorm:"foreignKey:RescheduledToSessionID" json:"rescheduled_to_session,omitempty"`
	RescheduleReason         string            `gorm:"type:text" json:"reschedule_reason,omitempty"`

	StartedAt   *time.Time `json:"started_at,omitempty"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
	// StatusUpdatedByUserID captures the user who last changed status.
	StatusUpdatedByUserID *uuid.UUID `gorm:"type:uuid" json:"status_updated_by_user_id,omitempty"`
	StatusUpdatedByUser   *User      `gorm:"foreignKey:StatusUpdatedByUserID" json:"status_updated_by_user,omitempty"`
}

func (TreatmentSession) TableName() string { return "treatment_sessions" }

// TherapistReassignmentAudit records plan-level therapist changes and which
// sessions were affected (by policy: eligible future PENDING/SCHEDULED,
// non-overridden sessions).
type TherapistReassignmentAudit struct {
	BaseModel
	PlanID           uuid.UUID         `gorm:"type:uuid;not null;index" json:"plan_id"`
	Plan             TreatmentPlan     `gorm:"foreignKey:PlanID" json:"-"`
	SessionID        *uuid.UUID        `gorm:"type:uuid;index" json:"session_id,omitempty"`
	Session          *TreatmentSession `gorm:"foreignKey:SessionID" json:"-"`
	Scope            string            `gorm:"type:varchar(20);not null;default:'PLAN'" json:"scope"`
	FromTherapistID  *uuid.UUID        `gorm:"type:uuid" json:"from_therapist_id,omitempty"`
	FromTherapist    *User             `gorm:"foreignKey:FromTherapistID" json:"from_therapist,omitempty"`
	ToTherapistID    *uuid.UUID        `gorm:"type:uuid" json:"to_therapist_id,omitempty"`
	ToTherapist      *User             `gorm:"foreignKey:ToTherapistID" json:"to_therapist,omitempty"`
	ChangedByUserID  uuid.UUID         `gorm:"type:uuid;not null" json:"changed_by_user_id"`
	ChangedByUser    *User             `gorm:"foreignKey:ChangedByUserID" json:"changed_by_user,omitempty"`
	Reason           string            `gorm:"type:text;not null" json:"reason"`
	EligibleSessions int               `gorm:"not null;default:0" json:"eligible_sessions"`
	UpdatedSessions  int               `gorm:"not null;default:0" json:"updated_sessions"`
}

func (TherapistReassignmentAudit) TableName() string { return "therapist_reassignment_audits" }

// TreatmentSessionRescheduleRequest lets the assigned therapist request a
// move without rewriting the original appointment. Approval is operational;
// the actual reschedule creates a linked replacement TreatmentSession.
type TreatmentSessionRescheduleRequest struct {
	BaseModel
	SessionID          uuid.UUID        `gorm:"type:uuid;not null;index" json:"session_id"`
	Session            TreatmentSession `gorm:"foreignKey:SessionID" json:"session,omitempty"`
	RequestedByUserID  uuid.UUID        `gorm:"type:uuid;not null;index" json:"requested_by_user_id"`
	RequestedByUser    User             `gorm:"foreignKey:RequestedByUserID" json:"requested_by_user,omitempty"`
	Reason             string           `gorm:"type:text;not null" json:"reason"`
	PreferredDate      *time.Time       `gorm:"type:date" json:"preferred_date,omitempty"`
	PreferredStartTime string           `gorm:"type:varchar(5)" json:"preferred_start_time,omitempty"`
	Status             string           `gorm:"type:varchar(20);not null;default:'PENDING';index" json:"status"`
	ReviewedByUserID   *uuid.UUID       `gorm:"type:uuid" json:"reviewed_by_user_id,omitempty"`
	ReviewedByUser     *User            `gorm:"foreignKey:ReviewedByUserID" json:"reviewed_by_user,omitempty"`
	ReviewedAt         *time.Time       `json:"reviewed_at,omitempty"`
	ReviewNotes        string           `gorm:"type:text" json:"review_notes,omitempty"`
}

func (TreatmentSessionRescheduleRequest) TableName() string {
	return "treatment_session_reschedule_requests"
}

// TreatmentPlanCounter tracks the last-issued treatment plan sequence per
// year so plan numbers look like PKR-2026-000001. A single row per year is
// row-locked and incremented inside the transaction that creates the plan.
type TreatmentPlanCounter struct {
	Year       int `gorm:"primaryKey"`
	LastNumber int `gorm:"not null;default:0"`
}

func (TreatmentPlanCounter) TableName() string { return "treatment_plan_counters" }
