package doctorleaves

import "time"

type CreateScheduleRequest struct {
	DoctorID  string `json:"doctor_id" binding:"required,uuid"`
	Weekday   int    `json:"weekday" binding:"gte=0,lte=6"`
	StartTime string `json:"start_time" binding:"required"`
	EndTime   string `json:"end_time" binding:"required"`
	IsActive  *bool  `json:"is_active"`
}

type UpdateScheduleRequest struct {
	Weekday   int    `json:"weekday" binding:"gte=0,lte=6"`
	StartTime string `json:"start_time" binding:"required"`
	EndTime   string `json:"end_time" binding:"required"`
	IsActive  *bool  `json:"is_active" binding:"required"`
}

type SyncSchedulesRequest struct {
	DoctorID  string              `json:"doctor_id" binding:"required,uuid"`
	Schedules []ScheduleItemInput `json:"schedules"`
}

type ScheduleItemInput struct {
	ID        *string `json:"id,omitempty"`
	Weekday   int     `json:"weekday" binding:"gte=0,lte=6"`
	StartTime string  `json:"start_time" binding:"required"`
	EndTime   string  `json:"end_time" binding:"required"`
	IsActive  bool    `json:"is_active"`
}

type ScheduleStatsResponse struct {
	TotalDoctors           int64 `json:"total_doctors"`
	DoctorsWithSchedule    int64 `json:"doctors_with_schedule"`
	DoctorsWithoutSchedule int64 `json:"doctors_without_schedule"`
	InactiveDoctors        int64 `json:"inactive_doctors"`
}

type ApplyLeaveRequest struct {
	DoctorID  string `json:"doctor_id" binding:"omitempty,uuid"`
	LeaveType string `json:"leave_type" binding:"required"`
	FromDate  string `json:"from_date" binding:"required"`
	ToDate    string `json:"to_date" binding:"required"`
	Reason    string `json:"reason"`
}

type RejectLeaveRequest struct {
	Reason string `json:"reason"`
}

type ReassignAppointmentRequest struct {
	DoctorID        string `json:"doctor_id"`
	AppointmentDate string `json:"appointment_date"`
	TimeSlot        string `json:"time_slot"`
}

type ScheduleResponse struct {
	ID        string `json:"id"`
	DoctorID  string `json:"doctor_id"`
	Weekday   int    `json:"weekday"`
	StartTime string `json:"start_time"`
	EndTime   string `json:"end_time"`
	IsActive  bool   `json:"is_active"`
}

type LeaveResponse struct {
	ID               string  `json:"id"`
	DoctorID         string  `json:"doctor_id"`
	DoctorName       string  `json:"doctor_name"`
	LeaveType        string  `json:"leave_type"`
	FromDate         string  `json:"from_date"`
	ToDate           string  `json:"to_date"`
	Reason           string  `json:"reason"`
	Status           string  `json:"status"`
	AppliedByUserID  *string `json:"applied_by_user_id,omitempty"`
	ApprovedByUserID *string `json:"approved_by_user_id,omitempty"`
	ApprovedByName   string  `json:"approved_by_name,omitempty"`
	ApprovedAt       *string `json:"approved_at,omitempty"`
	RejectedReason   string  `json:"rejected_reason,omitempty"`
	CreatedAt        string  `json:"created_at"`
}

type AvailabilityEntry struct {
	DoctorID   string `json:"doctor_id"`
	DoctorName string `json:"doctor_name"`
	Date       string `json:"date"`
	Status     string `json:"status"` // Available | Half Day | On Leave | Not Scheduled
	LeaveType  string `json:"leave_type,omitempty"`
}

type AffectedAppointment struct {
	ID             string `json:"id"`
	PatientID      string `json:"patient_id"`
	PatientName    string `json:"patient_name"`
	DoctorID       string `json:"doctor_id"`
	AppointmentDate string `json:"appointment_date"`
	TimeSlot       string `json:"time_slot"`
	TokenNumber    int    `json:"token_number"`
	Status         string `json:"status"`
	Reason         string `json:"reason"`
}

var _ = time.Time{}