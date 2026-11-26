package models

import (
	"time"

	"github.com/google/uuid"
)

// DoctorSchedule is a weekly working window for a doctor. Multiple rows
// per weekday are allowed to express split shifts. Weekday follows Go's
// time.Weekday convention (0=Sunday .. 6=Saturday).
type DoctorSchedule struct {
	BaseModel
	DoctorID  uuid.UUID `gorm:"type:uuid;not null;index:idx_doctor_weekday_schedule" json:"doctor_id"`
	Doctor    Doctor    `gorm:"foreignKey:DoctorID" json:"doctor,omitempty"`
	Weekday   int       `gorm:"not null;index:idx_doctor_weekday_schedule" json:"weekday"`
	StartTime string    `gorm:"type:varchar(5);not null" json:"start_time"`
	EndTime   string    `gorm:"type:varchar(5);not null" json:"end_time"`
	IsActive  bool      `gorm:"not null;default:true" json:"is_active"`
}

func (DoctorSchedule) TableName() string { return "doctor_schedules" }

// DoctorLeave is a leave request for a doctor. LeaveType distinguishes
// full-day / half-day / emergency / advance leave. Status tracks the
// approval workflow (pending/approved/rejected). Employment status and
// working schedule are deliberately kept on their own tables/fields so
// they are never conflated with leave status.
type DoctorLeave struct {
	BaseModel
	DoctorID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"doctor_id"`
	Doctor          Doctor     `gorm:"foreignKey:DoctorID" json:"doctor,omitempty"`
	LeaveType       string     `gorm:"type:varchar(30);not null" json:"leave_type"`
	FromDate        time.Time  `gorm:"type:date;not null;index" json:"from_date"`
	ToDate          time.Time  `gorm:"type:date;not null;index" json:"to_date"`
	Reason          string     `gorm:"type:text" json:"reason"`
	Status          string     `gorm:"type:varchar(20);not null;default:'PENDING'" json:"status"`
	AppliedByUserID *uuid.UUID `gorm:"type:uuid" json:"applied_by_user_id,omitempty"`
	AppliedByUser   *User      `gorm:"foreignKey:AppliedByUserID" json:"applied_by_user,omitempty"`
	ApprovedByUserID *uuid.UUID `gorm:"type:uuid" json:"approved_by_user_id,omitempty"`
	ApprovedByUser   *User      `gorm:"foreignKey:ApprovedByUserID" json:"approved_by_user,omitempty"`
	ApprovedAt      *time.Time `json:"approved_at,omitempty"`
	RejectedReason  string     `gorm:"type:text" json:"rejected_reason,omitempty"`
}

func (DoctorLeave) TableName() string { return "doctor_leaves" }

// Leave type constants.
const (
	LeaveTypeFullDay     = "FULL_DAY"
	LeaveTypeFirstHalf   = "FIRST_HALF"
	LeaveTypeSecondHalf  = "SECOND_HALF"
	LeaveTypeEmergency   = "EMERGENCY"
	LeaveTypeAdvance     = "ADVANCE"
)

// Leave status constants.
const (
	LeaveStatusPending  = "PENDING"
	LeaveStatusApproved = "APPROVED"
	LeaveStatusRejected = "REJECTED"
)