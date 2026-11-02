package models

import (
	"time"

	"github.com/google/uuid"
)

// Delivery types for BirthRecord.
const (
	DeliveryTypeNormal   = "NORMAL"
	DeliveryTypeCesarean = "CESAREAN"
	DeliveryTypeForceps  = "FORCEPS"
	DeliveryTypeAssisted = "ASSISTED"
	DeliveryTypeBreech   = "BREECH"
)

// Record status lifecycle constants.
const (
	RecordStatusRegistered  = "REGISTERED"
	RecordStatusCertified   = "CERTIFIED"
	RecordStatusProvisional = "PROVISIONAL"
	RecordStatusArchived    = "ARCHIVED"
)

// BirthRecord represents an internal hospital birth intimation / registration record.
// Note: This is an internal hospital record/slip and not a government-issued civil certificate.
type BirthRecord struct {
	BaseModel
	CaseNumber        string     `gorm:"type:varchar(50);uniqueIndex;not null" json:"case_number"` // e.g. BR-2026-0001
	ChildName         string     `gorm:"type:varchar(100)" json:"child_name"`                     // e.g. "Jenson" or "Baby of [Mother]"
	Gender            string     `gorm:"type:varchar(20);not null" json:"gender"`                  // MALE, FEMALE, OTHER
	BirthDate         time.Time  `gorm:"type:date;not null" json:"birth_date"`
	BirthTime         string     `gorm:"type:varchar(20);not null" json:"birth_time"`              // e.g. "10:30 AM"
	BirthWeightKg     float64    `gorm:"type:decimal(5,2)" json:"birth_weight_kg"`                 // e.g. 3.25
	BloodGroup        string     `gorm:"type:varchar(10)" json:"blood_group"`                      // e.g. "B+"
	DeliveryType      string     `gorm:"type:varchar(50);not null;default:'NORMAL'" json:"delivery_type"`

	// Mother details
	MotherPatientID   *uuid.UUID `gorm:"type:uuid;index" json:"mother_patient_id,omitempty"`
	MotherPatient     *Patient   `gorm:"foreignKey:MotherPatientID" json:"mother_patient,omitempty"`
	MotherAdmissionID *uuid.UUID `gorm:"type:uuid;index" json:"mother_admission_id,omitempty"`
	MotherAdmission   *Admission `gorm:"foreignKey:MotherAdmissionID" json:"mother_admission,omitempty"`
	MotherName        string     `gorm:"type:varchar(100);not null" json:"mother_name"`
	MotherUHID        string     `gorm:"type:varchar(50)" json:"mother_uhid"`
	MotherAge         int        `json:"mother_age"`

	// Father / Guardian details
	FatherName        string     `gorm:"type:varchar(100)" json:"father_name"`
	ContactMobile     string     `gorm:"type:varchar(20);not null" json:"contact_mobile"`
	Address           string     `gorm:"type:text" json:"address"`

	// Clinical details
	DoctorID          *uuid.UUID `gorm:"type:uuid;index" json:"doctor_id,omitempty"`
	Doctor            *Doctor    `gorm:"foreignKey:DoctorID" json:"doctor,omitempty"`
	DoctorName        string     `gorm:"type:varchar(100)" json:"doctor_name"`
	DeliveryNotes     string     `gorm:"type:text" json:"delivery_notes"`
	Complications     string     `gorm:"type:text" json:"complications"`

	// Registered Newborn Patient (optional linking)
	NewbornPatientID  *uuid.UUID `gorm:"type:uuid;index" json:"newborn_patient_id,omitempty"`
	NewbornPatient    *Patient   `gorm:"foreignKey:NewbornPatientID" json:"newborn_patient,omitempty"`
	NewbornUHID       string     `gorm:"type:varchar(50)" json:"newborn_uhid"`

	// Status & Audit
	Status            string     `gorm:"type:varchar(20);not null;default:'REGISTERED'" json:"status"`
	CreatedByUserID   uuid.UUID  `gorm:"type:uuid;not null" json:"created_by_user_id"`
	CreatedBy         *User      `gorm:"foreignKey:CreatedByUserID" json:"created_by,omitempty"`
}

func (BirthRecord) TableName() string { return "birth_records" }

// BirthRecordCounter tracks sequential numbering for birth cases (BR-YYYY-XXXX).
type BirthRecordCounter struct {
	Year       int `gorm:"primaryKey"`
	LastNumber int `gorm:"not null;default:0"`
}

func (BirthRecordCounter) TableName() string { return "birth_record_counters" }

// DeathRecord represents an internal hospital death intimation / mortality record.
// Note: This is an internal hospital record/slip and not a government-issued civil certificate.
type DeathRecord struct {
	BaseModel
	CaseNumber            string     `gorm:"type:varchar(50);uniqueIndex;not null" json:"case_number"` // e.g. DR-2026-0001

	// Patient details
	PatientID             *uuid.UUID `gorm:"type:uuid;index" json:"patient_id,omitempty"`
	Patient               *Patient   `gorm:"foreignKey:PatientID" json:"patient,omitempty"`
	PatientUHID           string     `gorm:"type:varchar(50)" json:"patient_uhid"`
	PatientName           string     `gorm:"type:varchar(100);not null" json:"patient_name"`
	Gender                string     `gorm:"type:varchar(20);not null" json:"gender"`
	Age                   int        `json:"age"`

	// IPD link (if deceased while admitted)
	AdmissionID           *uuid.UUID `gorm:"type:uuid;index" json:"admission_id,omitempty"`
	Admission             *Admission `gorm:"foreignKey:AdmissionID" json:"admission,omitempty"`
	AdmissionNo           string     `gorm:"type:varchar(50)" json:"admission_no"`

	// Event details
	DeathDate             time.Time  `gorm:"type:date;not null" json:"death_date"`
	DeathTime             string     `gorm:"type:varchar(20);not null" json:"death_time"` // e.g. "04:15 PM"
	PlaceOfDeath          string     `gorm:"type:varchar(100);not null;default:'IPD_WARD'" json:"place_of_death"` // IPD_WARD, ICU, EMERGENCY, BROUGHT_DEAD

	// Cause of death & clinical certification
	CauseOfDeathPrimary   string     `gorm:"type:text;not null" json:"cause_of_death_primary"`
	CauseOfDeathSecondary string     `gorm:"type:text" json:"cause_of_death_secondary"`
	IsAutopsyRequested    bool       `gorm:"default:false" json:"is_autopsy_requested"`

	DoctorID              *uuid.UUID `gorm:"type:uuid;index" json:"doctor_id,omitempty"`
	Doctor                *Doctor    `gorm:"foreignKey:DoctorID" json:"doctor,omitempty"`
	DoctorName            string     `gorm:"type:varchar(100);not null" json:"doctor_name"`

	// Relative / Informant details
	GuardianName          string     `gorm:"type:varchar(100);not null" json:"guardian_name"`
	GuardianRelation      string     `gorm:"type:varchar(50);not null" json:"guardian_relation"` // Father, Mother, Spouse, Son, Daughter, Other
	ContactMobile         string     `gorm:"type:varchar(20);not null" json:"contact_mobile"`
	Address               string     `gorm:"type:text" json:"address"`

	Notes                 string     `gorm:"type:text" json:"notes"`
	Status                string     `gorm:"type:varchar(20);not null;default:'CERTIFIED'" json:"status"`

	CreatedByUserID       uuid.UUID  `gorm:"type:uuid;not null" json:"created_by_user_id"`
	CreatedBy             *User      `gorm:"foreignKey:CreatedByUserID" json:"created_by,omitempty"`
}

func (DeathRecord) TableName() string { return "death_records" }

// DeathRecordCounter tracks sequential numbering for death cases (DR-YYYY-XXXX).
type DeathRecordCounter struct {
	Year       int `gorm:"primaryKey"`
	LastNumber int `gorm:"not null;default:0"`
}

func (DeathRecordCounter) TableName() string { return "death_record_counters" }
