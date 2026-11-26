package users

import (
	"fmt"

	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
	"github.com/google/uuid"
)

// Service contains staff-user business logic.
type Service interface {
	Create(req CreateUserRequest, actingRole string) (*models.User, error)
	List() ([]models.User, error)
	GetByID(id uuid.UUID) (*models.User, error)
	Update(id uuid.UUID, req UpdateUserRequest, actingRole string) (*models.User, error)
	Delete(id uuid.UUID, actingUserID uuid.UUID) error
}

type service struct {
	repo Repository
}

// NewService builds a Service.
func NewService(repo Repository) Service {
	return &service{repo: repo}
}

func (s *service) Create(req CreateUserRequest, actingRole string) (*models.User, error) {
	if s.repo.EmailExists(req.Email) {
		return nil, ErrDuplicateEmail
	}
	if s.repo.MobileExists(req.Mobile) {
		return nil, ErrDuplicateMobile
	}

	roleID, err := uuid.Parse(req.RoleID)
	if err != nil {
		return nil, fmt.Errorf("invalid role_id: %w", err)
	}
	role, err := s.repo.FindRoleByID(roleID)
	if err != nil {
		return nil, err
	}
	if role.Name == models.RoleSuperAdmin && actingRole != models.RoleSuperAdmin {
		return nil, ErrForbiddenSuperAdminManage
	}

	hash, err := utils.HashPassword(req.Password)
	if err != nil {
		return nil, err
	}

	user := &models.User{
		FullName:               req.FullName,
		FirstName:              req.FirstName,
		LastName:               req.LastName,
		Gender:                 req.Gender,
		DateOfBirth:            req.DateOfBirth,
		BloodGroup:             req.BloodGroup,
		MaritalStatus:          req.MaritalStatus,
		Nationality:            req.Nationality,
		Email:                  req.Email,
		Mobile:                 req.Mobile,
		PasswordHash:           hash,
		Username:               req.Username,
		PhotoURL:               req.PhotoURL,
		Bio:                    req.Bio,
		EmergencyContactName:   req.EmergencyContactName,
		EmergencyContactNumber: req.EmergencyContactNumber,
		Address:                req.Address,
		City:                   req.City,
		State:                  req.State,
		PostalCode:             req.PostalCode,
		Country:                req.Country,
		StaffID:                req.StaffID,
		JoinDate:               req.JoinDate,
		DepartmentID:           req.DepartmentID,
		DepartmentName:         req.DepartmentName,
		Designation:            req.Designation,
		Specialization:         req.Specialization,
		ExperienceYears:        req.ExperienceYears,
		EmploymentType:         req.EmploymentType,
		Shift:                  req.Shift,
		Qualification:          req.Qualification,
		University:             req.University,
		PassingYear:            req.PassingYear,
		Certifications:         req.Certifications,
		RegistrationNo:         req.RegistrationNo,
		IsActive:               true,
		RoleID:                 roleID,
	}
	if err := s.repo.Create(user); err != nil {
		return nil, err
	}
	return s.repo.FindByID(user.ID)
}

func (s *service) List() ([]models.User, error) {
	return s.repo.FindAll()
}

func (s *service) GetByID(id uuid.UUID) (*models.User, error) {
	return s.repo.FindByID(id)
}

func (s *service) Update(id uuid.UUID, req UpdateUserRequest, actingRole string) (*models.User, error) {
	user, err := s.repo.FindByID(id)
	if err != nil {
		return nil, err
	}
	if user.Role.Name == models.RoleSuperAdmin && actingRole != models.RoleSuperAdmin {
		return nil, ErrForbiddenSuperAdminManage
	}

	roleID, err := uuid.Parse(req.RoleID)
	if err != nil {
		return nil, fmt.Errorf("invalid role_id: %w", err)
	}
	role, err := s.repo.FindRoleByID(roleID)
	if err != nil {
		return nil, err
	}
	if role.Name == models.RoleSuperAdmin && actingRole != models.RoleSuperAdmin {
		return nil, ErrForbiddenSuperAdminManage
	}

	if req.Email != user.Email && s.repo.EmailExists(req.Email) {
		return nil, ErrDuplicateEmail
	}
	if req.Mobile != user.Mobile && s.repo.MobileExists(req.Mobile) {
		return nil, ErrDuplicateMobile
	}

	user.FullName = req.FullName
	user.FirstName = req.FirstName
	user.LastName = req.LastName
	user.Gender = req.Gender
	user.DateOfBirth = req.DateOfBirth
	user.BloodGroup = req.BloodGroup
	user.MaritalStatus = req.MaritalStatus
	user.Nationality = req.Nationality
	user.Email = req.Email
	user.Mobile = req.Mobile
	user.RoleID = roleID
	user.Username = req.Username
	user.PhotoURL = req.PhotoURL
	user.Bio = req.Bio
	user.EmergencyContactName = req.EmergencyContactName
	user.EmergencyContactNumber = req.EmergencyContactNumber
	user.Address = req.Address
	user.City = req.City
	user.State = req.State
	user.PostalCode = req.PostalCode
	user.Country = req.Country
	user.StaffID = req.StaffID
	user.JoinDate = req.JoinDate
	user.DepartmentID = req.DepartmentID
	user.DepartmentName = req.DepartmentName
	user.Designation = req.Designation
	user.Specialization = req.Specialization
	user.ExperienceYears = req.ExperienceYears
	user.EmploymentType = req.EmploymentType
	user.Shift = req.Shift
	user.Qualification = req.Qualification
	user.University = req.University
	user.PassingYear = req.PassingYear
	user.Certifications = req.Certifications
	user.RegistrationNo = req.RegistrationNo
	if req.IsActive != nil {
		user.IsActive = *req.IsActive
	}
	if req.Password != "" {
		hash, err := utils.HashPassword(req.Password)
		if err != nil {
			return nil, err
		}
		user.PasswordHash = hash
	}

	if err := s.repo.Update(user); err != nil {
		return nil, err
	}
	return s.repo.FindByID(id)
}

func (s *service) Delete(id uuid.UUID, actingUserID uuid.UUID) error {
	if id == actingUserID {
		return ErrSelfDelete
	}
	user, err := s.repo.FindByID(id)
	if err != nil {
		return err
	}
	if user.Role.Name == models.RoleSuperAdmin {
		return ErrCannotDeactivateSuperAdmin
	}
	return s.repo.Delete(id)
}
