package models

import "github.com/google/uuid"

// User represents an account that can log into AHMS. A user always has
// exactly one Role. Doctors also have a corresponding row in the
// `doctors` table (linked via Doctor.UserID) added in the doctors module.
type User struct {
	BaseModel
	FullName       string `gorm:"type:varchar(150);not null" json:"full_name"`
	FirstName      string `gorm:"type:varchar(80)" json:"first_name"`
	LastName       string `gorm:"type:varchar(80)" json:"last_name"`
	Gender         string `gorm:"type:varchar(20)" json:"gender"`
	DateOfBirth    string `gorm:"type:varchar(20)" json:"date_of_birth"`
	BloodGroup     string `gorm:"type:varchar(10)" json:"blood_group"`
	MaritalStatus  string `gorm:"type:varchar(25)" json:"marital_status"`
	Nationality    string `gorm:"type:varchar(60)" json:"nationality"`
	Email          string `gorm:"type:varchar(150);uniqueIndex;not null" json:"email"`
	Mobile         string `gorm:"type:varchar(15);uniqueIndex;not null" json:"mobile"`
	PasswordHash   string `gorm:"type:varchar(255);not null" json:"-"`
	Username       string `gorm:"type:varchar(80)" json:"username"`
	PhotoURL       string `gorm:"type:varchar(255)" json:"photo_url"`
	Bio            string `gorm:"type:text" json:"bio"`

	// Contact & Emergency
	EmergencyContactName   string `gorm:"type:varchar(120)" json:"emergency_contact_name"`
	EmergencyContactNumber string `gorm:"type:varchar(20)" json:"emergency_contact_number"`
	Address                string `gorm:"type:text" json:"address"`
	City                   string `gorm:"type:varchar(80)" json:"city"`
	State                  string `gorm:"type:varchar(80)" json:"state"`
	PostalCode             string `gorm:"type:varchar(20)" json:"postal_code"`
	Country                string `gorm:"type:varchar(60)" json:"country"`

	// Professional & Qualifications
	StaffID         string `gorm:"type:varchar(40)" json:"staff_id"`
	JoinDate        string `gorm:"type:varchar(20)" json:"join_date"`
	DepartmentID    string `gorm:"type:varchar(40)" json:"department_id"`
	DepartmentName  string `gorm:"type:varchar(120)" json:"department_name"`
	Designation     string `gorm:"type:varchar(150)" json:"designation"`
	Specialization  string `gorm:"type:varchar(150)" json:"specialization"`
	ExperienceYears string `gorm:"type:varchar(20)" json:"experience_years"`
	EmploymentType  string `gorm:"type:varchar(40)" json:"employment_type"`
	Shift           string `gorm:"type:varchar(40)" json:"shift"`
	Qualification   string `gorm:"type:varchar(150)" json:"qualification"`
	University      string `gorm:"type:varchar(150)" json:"university"`
	PassingYear     string `gorm:"type:varchar(10)" json:"passing_year"`
	Certifications  string `gorm:"type:text" json:"certifications"`
	RegistrationNo  string `gorm:"type:varchar(100)" json:"registration_no"`
	IsActive        bool   `gorm:"default:true" json:"is_active"`
	// MustChangePassword is set for accounts provisioned with a shared,
	// admin-issued password. RequireAuth blocks every endpoint except
	// /auth/me, /auth/change-password and /auth/logout until the user
	// sets their own password.
	MustChangePassword bool `gorm:"not null;default:false" json:"must_change_password"`

	RoleID uuid.UUID `gorm:"type:uuid;not null" json:"role_id"`
	Role   Role      `gorm:"foreignKey:RoleID" json:"role,omitempty"`
}

func (User) TableName() string {
	return "users"
}
