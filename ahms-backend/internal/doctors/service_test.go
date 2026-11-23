package doctors

import (
	"errors"
	"testing"

	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
	"github.com/google/uuid"
)

// fakeRepo is an in-memory repository for unit testing the doctor service layer.
type fakeRepo struct {
	doctors map[uuid.UUID]*models.Doctor
	users   map[uuid.UUID]*models.User
	emails  map[string]bool
	mobiles map[string]bool
	roleID  uuid.UUID
}

func newFakeRepo() *fakeRepo {
	roleID := uuid.New()
	return &fakeRepo{
		doctors: map[uuid.UUID]*models.Doctor{},
		users:   map[uuid.UUID]*models.User{},
		emails:  map[string]bool{},
		mobiles: map[string]bool{},
		roleID:  roleID,
	}
}

func (f *fakeRepo) CreateWithUser(user *models.User, doctor *models.Doctor) error {
	user.ID = uuid.New()
	doctor.ID = uuid.New()
	doctor.UserID = user.ID
	doctor.User = *user
	f.users[user.ID] = user
	f.doctors[doctor.ID] = doctor
	f.emails[user.Email] = true
	f.mobiles[user.Mobile] = true
	return nil
}

func (f *fakeRepo) FindAll() ([]models.Doctor, error) {
	out := make([]models.Doctor, 0, len(f.doctors))
	for _, d := range f.doctors {
		out = append(out, *d)
	}
	return out, nil
}

func (f *fakeRepo) FindByID(id uuid.UUID) (*models.Doctor, error) {
	if d, ok := f.doctors[id]; ok {
		// return a clone
		cloned := *d
		return &cloned, nil
	}
	return nil, ErrNotFound
}

func (f *fakeRepo) FindByUserID(userID uuid.UUID) (*models.Doctor, error) {
	for _, d := range f.doctors {
		if d.UserID == userID {
			cloned := *d
			return &cloned, nil
		}
	}
	return nil, ErrNotFound
}

func (f *fakeRepo) Update(doctor *models.Doctor) error {
	if _, ok := f.doctors[doctor.ID]; !ok {
		return ErrNotFound
	}
	f.doctors[doctor.ID] = doctor
	if doctor.UserID != uuid.Nil {
		f.users[doctor.UserID] = &doctor.User
	}
	return nil
}

func (f *fakeRepo) Delete(id uuid.UUID) error {
	if d, ok := f.doctors[id]; ok {
		d.IsActive = false
		return nil
	}
	return ErrNotFound
}

func (f *fakeRepo) Count() (int64, error) {
	var c int64
	for _, d := range f.doctors {
		if d.IsActive {
			c++
		}
	}
	return c, nil
}

func (f *fakeRepo) EmailExists(email string) bool   { return f.emails[email] }
func (f *fakeRepo) MobileExists(mobile string) bool { return f.mobiles[mobile] }
func (f *fakeRepo) DoctorRoleID() (uuid.UUID, error) { return f.roleID, nil }
func (f *fakeRepo) HasInConsultation(id uuid.UUID) (bool, error) { return false, nil }

func seedDoctor(f *fakeRepo) *models.Doctor {
	docID := uuid.New()
	userID := uuid.New()
	deptID := uuid.New()

	oldHash, _ := utils.HashPassword("OldSecret123!")
	user := &models.User{
		BaseModel:          models.BaseModel{ID: userID},
		FullName:           "Dr. Original Name",
		Email:              "doctor@ahms.local",
		Mobile:             "9876543210",
		PasswordHash:       oldHash,
		MustChangePassword: true,
		IsActive:           true,
	}
	doc := &models.Doctor{
		BaseModel:       models.BaseModel{ID: docID},
		UserID:          userID,
		User:            *user,
		DepartmentID:    deptID,
		Specialization:  "Kayachikitsa",
		Qualification:   "B.A.M.S.",
		Designation:     "Specialist",
		RegistrationNo:  "REG123",
		ExperienceYears: 8,
		IsActive:        true,
	}
	f.users[userID] = user
	f.doctors[docID] = doc
	f.emails[user.Email] = true
	f.mobiles[user.Mobile] = true
	return doc
}

func TestUpdateDoctorWithoutPasswordKeepsExistingPassword(t *testing.T) {
	repo := newFakeRepo()
	doc := seedDoctor(repo)
	svc := NewService(repo)

	active := true
	req := UpdateDoctorRequest{
		FullName:        "Dr. Updated Name",
		Mobile:          "9876543210",
		DepartmentID:    doc.DepartmentID.String(),
		Specialization:  "Panchakarma",
		Qualification:   "M.D.",
		Designation:     "Senior Specialist",
		RegistrationNo:  "REG123-UPDATED",
		ExperienceYears: 10,
		IsActive:        &active,
		Password:        "", // Empty: no password change requested
	}

	updated, err := svc.Update(doc.ID, req)
	if err != nil {
		t.Fatalf("unexpected error updating doctor: %v", err)
	}

	if updated.User.FullName != "Dr. Updated Name" {
		t.Errorf("expected FullName 'Dr. Updated Name', got '%s'", updated.User.FullName)
	}
	if updated.Specialization != "Panchakarma" {
		t.Errorf("expected Specialization 'Panchakarma', got '%s'", updated.Specialization)
	}

	// Verify old password is still valid and hash was not changed
	if !utils.CheckPassword(updated.User.PasswordHash, "OldSecret123!") {
		t.Errorf("expected old password to still be valid after update without password")
	}
}

func TestUpdateDoctorWithPasswordResetsCredential(t *testing.T) {
	repo := newFakeRepo()
	doc := seedDoctor(repo)
	svc := NewService(repo)

	active := true
	newPassword := "NewDoctorPassword2026!"
	req := UpdateDoctorRequest{
		FullName:        "Dr. Updated Name",
		Mobile:          "9876543210",
		DepartmentID:    doc.DepartmentID.String(),
		Specialization:  "Kayachikitsa",
		Qualification:   "B.A.M.S.",
		Designation:     "Specialist",
		RegistrationNo:  "REG123",
		ExperienceYears: 8,
		IsActive:        &active,
		Password:        newPassword, // Admin resets password
	}

	updated, err := svc.Update(doc.ID, req)
	if err != nil {
		t.Fatalf("unexpected error updating doctor with password: %v", err)
	}

	// 1. Old password must no longer work
	if utils.CheckPassword(updated.User.PasswordHash, "OldSecret123!") {
		t.Errorf("old password should NOT match after reset")
	}

	// 2. New password must match
	if !utils.CheckPassword(updated.User.PasswordHash, newPassword) {
		t.Errorf("new password failed bcrypt check")
	}

	// 3. MustChangePassword flag should be cleared
	if updated.User.MustChangePassword {
		t.Errorf("expected MustChangePassword to be false after admin reset")
	}

	// 4. Doctor email and User ID must remain unchanged
	if updated.User.Email != "doctor@ahms.local" {
		t.Errorf("doctor email was modified unexpectedly: %s", updated.User.Email)
	}
	if updated.UserID != doc.UserID {
		t.Errorf("doctor UserID was modified unexpectedly: %s != %s", updated.UserID, doc.UserID)
	}
}

func TestUpdateDoctorNotFound(t *testing.T) {
	repo := newFakeRepo()
	svc := NewService(repo)

	active := true
	req := UpdateDoctorRequest{
		FullName:        "Ghost Doctor",
		Mobile:          "9876543210",
		DepartmentID:    uuid.New().String(),
		Specialization:  "General",
		IsActive:        &active,
		Password:        "Password123!",
	}

	_, err := svc.Update(uuid.New(), req)
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestUpdateDoctorMissingLinkedUserReturnsError(t *testing.T) {
	repo := newFakeRepo()
	svc := NewService(repo)

	docID := uuid.New()
	deptID := uuid.New()
	doc := &models.Doctor{
		BaseModel:    models.BaseModel{ID: docID},
		UserID:       uuid.Nil,
		DepartmentID: deptID,
	}
	repo.doctors[docID] = doc

	active := true
	req := UpdateDoctorRequest{
		FullName:       "Dr. Unlinked",
		Mobile:         "9876543210",
		DepartmentID:   deptID.String(),
		Specialization: "Kayachikitsa",
		IsActive:       &active,
		Password:       "ValidPassword123!",
	}

	_, err := svc.Update(docID, req)
	if err == nil {
		t.Fatalf("expected error when resetting password for doctor without linked user, got nil")
	}
}
