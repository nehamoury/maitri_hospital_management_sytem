// Package users implements staff account CRUD. Unlike doctors (which
// provision a fixed DOCTOR login), this module creates and manages any
// staff user: receptionists, pharmacists, billing clerks, nurses,
// therapists, lab staff, admins — by choosing a role ID at creation time.
package users

// CreateUserRequest is the payload for POST /api/v1/users.
type CreateUserRequest struct {
	FullName               string `json:"full_name" binding:"required,min=2,max=150"`
	FirstName              string `json:"first_name" binding:"max=80"`
	LastName               string `json:"last_name" binding:"max=80"`
	Gender                 string `json:"gender" binding:"max=20"`
	DateOfBirth            string `json:"date_of_birth" binding:"max=20"`
	BloodGroup             string `json:"blood_group" binding:"max=10"`
	MaritalStatus          string `json:"marital_status" binding:"max=25"`
	Nationality            string `json:"nationality" binding:"max=60"`
	Email                  string `json:"email" binding:"required,email"`
	Mobile                 string `json:"mobile" binding:"required,min=10,max=15"`
	Password               string `json:"password" binding:"required,min=8"`
	Username               string `json:"username" binding:"max=80"`
	PhotoURL               string `json:"photo_url" binding:"max=255"`
	Bio                    string `json:"bio"`
	RoleID                 string `json:"role_id" binding:"required,uuid"`
	EmergencyContactName   string `json:"emergency_contact_name" binding:"max=120"`
	EmergencyContactNumber string `json:"emergency_contact_number" binding:"max=20"`
	Address                string `json:"address"`
	City                   string `json:"city" binding:"max=80"`
	State                  string `json:"state" binding:"max=80"`
	PostalCode             string `json:"postal_code" binding:"max=20"`
	Country                string `json:"country" binding:"max=60"`
	StaffID                string `json:"staff_id" binding:"max=40"`
	JoinDate               string `json:"join_date" binding:"max=20"`
	DepartmentID           string `json:"department_id" binding:"max=40"`
	DepartmentName         string `json:"department_name" binding:"max=120"`
	Designation            string `json:"designation" binding:"max=150"`
	Specialization         string `json:"specialization" binding:"max=150"`
	ExperienceYears        string `json:"experience_years" binding:"max=20"`
	EmploymentType         string `json:"employment_type" binding:"max=40"`
	Shift                  string `json:"shift" binding:"max=40"`
	Qualification          string `json:"qualification" binding:"max=150"`
	University             string `json:"university" binding:"max=150"`
	PassingYear            string `json:"passing_year" binding:"max=10"`
	Certifications         string `json:"certifications"`
	RegistrationNo         string `json:"registration_no" binding:"max=100"`
}

// UpdateUserRequest is the payload for PUT /api/v1/users/{id}.
// Password is optional; when provided it resets the login credential.
type UpdateUserRequest struct {
	FullName               string `json:"full_name" binding:"required,min=2,max=150"`
	FirstName              string `json:"first_name" binding:"max=80"`
	LastName               string `json:"last_name" binding:"max=80"`
	Gender                 string `json:"gender" binding:"max=20"`
	DateOfBirth            string `json:"date_of_birth" binding:"max=20"`
	BloodGroup             string `json:"blood_group" binding:"max=10"`
	MaritalStatus          string `json:"marital_status" binding:"max=25"`
	Nationality            string `json:"nationality" binding:"max=60"`
	Email                  string `json:"email" binding:"required,email"`
	Mobile                 string `json:"mobile" binding:"required,min=10,max=15"`
	RoleID                 string `json:"role_id" binding:"required,uuid"`
	Username               string `json:"username" binding:"max=80"`
	PhotoURL               string `json:"photo_url" binding:"max=255"`
	Bio                    string `json:"bio"`
	EmergencyContactName   string `json:"emergency_contact_name" binding:"max=120"`
	EmergencyContactNumber string `json:"emergency_contact_number" binding:"max=20"`
	Address                string `json:"address"`
	City                   string `json:"city" binding:"max=80"`
	State                  string `json:"state" binding:"max=80"`
	PostalCode             string `json:"postal_code" binding:"max=20"`
	Country                string `json:"country" binding:"max=60"`
	StaffID                string `json:"staff_id" binding:"max=40"`
	JoinDate               string `json:"join_date" binding:"max=20"`
	DepartmentID           string `json:"department_id" binding:"max=40"`
	DepartmentName         string `json:"department_name" binding:"max=120"`
	Designation            string `json:"designation" binding:"max=150"`
	Specialization         string `json:"specialization" binding:"max=150"`
	ExperienceYears        string `json:"experience_years" binding:"max=20"`
	EmploymentType         string `json:"employment_type" binding:"max=40"`
	Shift                  string `json:"shift" binding:"max=40"`
	Qualification          string `json:"qualification" binding:"max=150"`
	University             string `json:"university" binding:"max=150"`
	PassingYear            string `json:"passing_year" binding:"max=10"`
	Certifications         string `json:"certifications"`
	RegistrationNo         string `json:"registration_no" binding:"max=100"`
	IsActive               *bool  `json:"is_active" binding:"required"`
	Password               string `json:"password" binding:"omitempty,min=8"`
}

// UserResponse is the public shape of a staff user. It never exposes the
// password hash or any audit metadata.
type UserResponse struct {
	ID                     string `json:"id"`
	FullName               string `json:"full_name"`
	FirstName              string `json:"first_name"`
	LastName               string `json:"last_name"`
	Gender                 string `json:"gender"`
	DateOfBirth            string `json:"date_of_birth"`
	BloodGroup             string `json:"blood_group"`
	MaritalStatus          string `json:"marital_status"`
	Nationality            string `json:"nationality"`
	Email                  string `json:"email"`
	Mobile                 string `json:"mobile"`
	Username               string `json:"username"`
	PhotoURL               string `json:"photo_url"`
	Bio                    string `json:"bio"`
	RoleID                 string `json:"role_id"`
	RoleName               string `json:"role_name"`
	RoleDisplayName        string `json:"role_display_name"`
	EmergencyContactName   string `json:"emergency_contact_name"`
	EmergencyContactNumber string `json:"emergency_contact_number"`
	Address                string `json:"address"`
	City                   string `json:"city"`
	State                  string `json:"state"`
	PostalCode             string `json:"postal_code"`
	Country                string `json:"country"`
	StaffID                string `json:"staff_id"`
	JoinDate               string `json:"join_date"`
	DepartmentID           string `json:"department_id"`
	DepartmentName         string `json:"department_name"`
	Designation            string `json:"designation"`
	Specialization         string `json:"specialization"`
	ExperienceYears        string `json:"experience_years"`
	EmploymentType         string `json:"employment_type"`
	Shift                  string `json:"shift"`
	Qualification          string `json:"qualification"`
	University             string `json:"university"`
	PassingYear            string `json:"passing_year"`
	Certifications         string `json:"certifications"`
	RegistrationNo         string `json:"registration_no"`
	IsActive               bool   `json:"is_active"`
	CreatedAt              string `json:"created_at"`
}
