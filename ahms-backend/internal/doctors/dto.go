// Package doctors implements CRUD for doctor records. Creating a doctor
// also provisions a linked login account (role=DOCTOR).
package doctors

// CreateDoctorRequest is the payload for POST /api/v1/doctors.
type CreateDoctorRequest struct {
	FullName        string  `json:"full_name" binding:"required,min=2,max=150"`
	Email           string  `json:"email" binding:"required,email"`
	Mobile          string  `json:"mobile" binding:"required,min=10,max=15"`
	Password        string  `json:"password" binding:"required,min=8"`
	DepartmentID    string  `json:"department_id" binding:"required,uuid"`
	Specialization  string  `json:"specialization" binding:"required,min=2,max=150"`
	Qualification   string  `json:"qualification" binding:"max=150"`
	Designation     string  `json:"designation" binding:"max=150"`
	RegistrationNo  string  `json:"registration_no" binding:"max=100"`
	ExperienceYears int     `json:"experience_years" binding:"gte=0"`
	ConsultationFee float64 `json:"consultation_fee" binding:"gte=0"`
	ImageUrl        string  `json:"image_url"`
}

// UpdateDoctorRequest is the payload for PUT /api/v1/doctors/{id}.
// Password is optional; when provided, it securely resets the linked user account login credential.
type UpdateDoctorRequest struct {
	FullName        string  `json:"full_name" binding:"required,min=2,max=150"`
	Mobile          string  `json:"mobile" binding:"required,min=10,max=15"`
	DepartmentID    string  `json:"department_id" binding:"required,uuid"`
	Specialization  string  `json:"specialization" binding:"required,min=2,max=150"`
	Qualification   string  `json:"qualification" binding:"max=150"`
	Designation     string  `json:"designation" binding:"max=150"`
	RegistrationNo  string  `json:"registration_no" binding:"max=100"`
	ExperienceYears int     `json:"experience_years" binding:"gte=0"`
	ConsultationFee float64 `json:"consultation_fee" binding:"gte=0"`
	ImageUrl        string  `json:"image_url"`
	IsActive        *bool   `json:"is_active" binding:"required"`
	Password        string  `json:"password" binding:"omitempty,min=8"`
}

// DoctorResponse is the public shape of a doctor record.
type DoctorResponse struct {
	ID              string  `json:"id"`
	FullName        string  `json:"full_name"`
	Email           string  `json:"email"`
	Mobile          string  `json:"mobile"`
	DepartmentID    string  `json:"department_id"`
	DepartmentName  string  `json:"department_name"`
	Specialization  string  `json:"specialization"`
	Qualification   string  `json:"qualification"`
	Designation     string  `json:"designation"`
	RegistrationNo  string  `json:"registration_no"`
	ExperienceYears int     `json:"experience_years"`
	ConsultationFee float64 `json:"consultation_fee"`
	ImageUrl        string  `json:"image_url"`
	IsActive        bool    `json:"is_active"`
	CreatedAt       string  `json:"created_at"`
}
