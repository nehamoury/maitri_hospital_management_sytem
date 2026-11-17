package portal

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode"

	"github.com/ahms/backend/internal/auth"
	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

// Service contains patient-portal business logic.
type Service interface {
	Login(uhid, mobile, password string) (*LoginResponse, error)
	Activate(uhid, mobile, password string) (*LoginResponse, error)
	StaffSetPassword(patientID uuid.UUID, password string) error
	Logout(accessToken, refreshToken string)
	Profile(patientID uuid.UUID) (*ProfileResponse, error)
	Appointments(patientID uuid.UUID) ([]PortalAppointmentResponse, error)
	BookAppointment(patientID uuid.UUID, req BookAppointmentRequest) (*PortalAppointmentResponse, error)
	Prescriptions(patientID uuid.UUID) ([]PortalPrescriptionResponse, error)
	PrescriptionForPrint(patientID, id uuid.UUID) (*models.Prescription, error)
	Bills(patientID uuid.UUID) ([]PortalBillResponse, error)
	BillForPrint(patientID, id uuid.UUID) (*models.Bill, error)
	DietCharts(patientID uuid.UUID) ([]PortalDietChartResponse, error)
}

type service struct {
	repo       Repository
	jwtManager *utils.JWTManager
	blacklist  *middleware.TokenBlacklist
}

// NewService builds a portal Service.
func NewService(repo Repository, jwtManager *utils.JWTManager, blacklist *middleware.TokenBlacklist) Service {
	return &service{repo: repo, jwtManager: jwtManager, blacklist: blacklist}
}

// Portal sentinels mapped by the handler to stable HTTP statuses.
var (
	ErrNotActivated     = errors.New("portal account not activated")
	ErrAlreadyActivated = errors.New("portal password already set")
	ErrWeakPassword     = errors.New("password must be at least 8 characters and include a letter and a digit")
)

func validPortalPassword(p string) bool {
	if len(p) < 8 || len(p) > 72 {
		return false
	}
	var letter, digit bool
	for _, r := range p {
		if unicode.IsLetter(r) {
			letter = true
		}
		if unicode.IsDigit(r) {
			digit = true
		}
	}
	common := []string{"password", "password1", "qwerty123", "12345678", "ahms1234", "demo1234", "asdf1234"}
	lower := strings.ToLower(p)
	for _, c := range common {
		if lower == c {
			return false
		}
	}
	return letter && digit
}

func issuePatientTokens(s *service, patient *models.Patient) (*LoginResponse, error) {
	permissions, err := s.repo.FindRolePermissionsByName(models.RolePatient)
	if err != nil {
		return nil, err
	}
	email := patient.Email
	if email == "" {
		email = "patient@ahms.local"
	}
	accessToken, err := s.jwtManager.GenerateAccessToken(patient.ID, email, models.RolePatient, false)
	if err != nil {
		return nil, err
	}
	refreshToken, err := s.jwtManager.GenerateRefreshToken(patient.ID, email, models.RolePatient, false)
	if err != nil {
		return nil, err
	}
	claims, err := s.jwtManager.Parse(refreshToken)
	if err != nil {
		return nil, fmt.Errorf("failed to parse refresh token: %w", err)
	}
	if err := s.repo.StoreRefreshToken(models.RefreshToken{
		UserID:    patient.ID,
		TokenHash: hashToken(refreshToken),
		ExpiresAt: claims.ExpiresAt.Time,
	}); err != nil {
		return nil, fmt.Errorf("failed to persist refresh token: %w", err)
	}
	return &LoginResponse{
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
		ExpiresIn:    3600,
		User: auth.UserResponse{
			ID:          patient.ID.String(),
			FullName:    patient.FullName,
			Email:       email,
			Mobile:      patient.Mobile,
			RoleName:    models.RolePatient,
			Permissions: permissions,
		},
	}, nil
}

func (s *service) Login(uhid, mobile, password string) (*LoginResponse, error) {
	patient, err := s.repo.FindPatientByUhidMobile(uhid, mobile)
	if err != nil {
		if errors.Is(err, ErrInvalidCredentials) {
			return nil, ErrInvalidCredentials
		}
		return nil, err
	}
	if patient.PortalPasswordHash == nil || *patient.PortalPasswordHash == "" {
		return nil, ErrNotActivated
	}
	if bcrypt.CompareHashAndPassword([]byte(*patient.PortalPasswordHash), []byte(password)) != nil {
		return nil, ErrInvalidCredentials
	}
	return issuePatientTokens(s, patient)
}

func (s *service) Activate(uhid, mobile, password string) (*LoginResponse, error) {
	if !validPortalPassword(password) {
		return nil, ErrWeakPassword
	}
	patient, err := s.repo.FindPatientByUhidMobile(uhid, mobile)
	if err != nil {
		return nil, err
	}
	if patient.PortalPasswordHash != nil && *patient.PortalPasswordHash != "" {
		return nil, ErrAlreadyActivated
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	str := string(hash)
	if err := s.repo.SetPortalPasswordHash(patient.ID, str); err != nil {
		return nil, err
	}
	return issuePatientTokens(s, patient)
}

func (s *service) StaffSetPassword(patientID uuid.UUID, password string) error {
	if !validPortalPassword(password) {
		return ErrWeakPassword
	}
	patient, err := s.repo.FindPatientByID(patientID)
	if err != nil {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	return s.repo.SetPortalPasswordHash(patient.ID, string(hash))
}

func (s *service) Logout(accessToken, refreshToken string) {
	s.blacklist.Add(accessToken, 60*time.Minute)
	if strings.TrimSpace(refreshToken) != "" {
		_ = s.repo.RevokeRefreshToken(hashToken(strings.TrimSpace(refreshToken)), "logout")
		return
	}
	if claims, err := s.jwtManager.Parse(accessToken); err == nil {
		_ = s.repo.RevokeRefreshTokensForUser(claims.UserID.String(), "logout")
	}
}

// hashToken is SHA-256 hex of a refresh token.
func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func (s *service) Profile(patientID uuid.UUID) (*ProfileResponse, error) {
	patient, err := s.repo.FindPatientByID(patientID)
	if err != nil {
		return nil, err
	}
	profile := toProfile(patient)
	return &profile, nil
}

func (s *service) Appointments(patientID uuid.UUID) ([]PortalAppointmentResponse, error) {
	list, err := s.repo.FindAppointmentsByPatient(patientID)
	if err != nil {
		return nil, err
	}
	resp := make([]PortalAppointmentResponse, 0, len(list))
	for i := range list {
		resp = append(resp, toAppointment(&list[i]))
	}
	return resp, nil
}

func (s *service) BookAppointment(patientID uuid.UUID, req BookAppointmentRequest) (*PortalAppointmentResponse, error) {
	doctorID, err := uuid.Parse(req.DoctorID)
	if err != nil {
		return nil, err
	}
	date, err := time.Parse("2006-01-02", req.AppointmentDate)
	if err != nil {
		return nil, err
	}

	appt := &models.Appointment{
		PatientID:       patientID,
		DoctorID:        doctorID,
		AppointmentDate: date,
		Reason:          req.Reason,
		TimeSlot:        req.TimeSlot,
	}
	if err := s.repo.CreateAppointmentWithToken(appt); err != nil {
		return nil, err
	}

	// Re-read with preloads to fill doctor name.
	list, err := s.repo.FindAppointmentsByPatient(patientID)
	if err != nil {
		return nil, err
	}
	for i := range list {
		if list[i].ID == appt.ID {
			resp := toAppointment(&list[i])
			return &resp, nil
		}
	}
	resp := toAppointment(&models.Appointment{
		BaseModel:       models.BaseModel{ID: appt.ID},
		DoctorID:        appt.DoctorID,
		AppointmentDate: appt.AppointmentDate,
		TokenNumber:     appt.TokenNumber,
		Status:          appt.Status,
		Reason:          appt.Reason,
	})
	return &resp, nil
}

func (s *service) Prescriptions(patientID uuid.UUID) ([]PortalPrescriptionResponse, error) {
	list, err := s.repo.FindPrescriptionsByPatient(patientID)
	if err != nil {
		return nil, err
	}
	resp := make([]PortalPrescriptionResponse, 0, len(list))
	for i := range list {
		resp = append(resp, toPrescription(&list[i]))
	}
	return resp, nil
}

func (s *service) PrescriptionForPrint(patientID, id uuid.UUID) (*models.Prescription, error) {
	return s.repo.FindPrescriptionByIDForPatient(patientID, id)
}

func (s *service) Bills(patientID uuid.UUID) ([]PortalBillResponse, error) {
	list, err := s.repo.FindBillsByPatient(patientID)
	if err != nil {
		return nil, err
	}
	resp := make([]PortalBillResponse, 0, len(list))
	for i := range list {
		resp = append(resp, toBill(&list[i]))
	}
	return resp, nil
}

func (s *service) BillForPrint(patientID, id uuid.UUID) (*models.Bill, error) {
	return s.repo.FindBillByIDForPatient(patientID, id)
}

// DietCharts returns the patient's own prescribed IPD diet charts. It shows
// both the current plan and past/cancelled plans (history is never deleted),
// with the saved day-wise menu rows.
func (s *service) DietCharts(patientID uuid.UUID) ([]PortalDietChartResponse, error) {
	plans, err := s.repo.FindDietPlansByPatient(patientID)
	if err != nil {
		return nil, err
	}
	if len(plans) == 0 {
		return []PortalDietChartResponse{}, nil
	}

	admissions, err := s.repo.FindAdmissionsByPatient(patientID)
	if err != nil {
		return nil, err
	}
	admissionByID := make(map[uuid.UUID]models.Admission, len(admissions))
	for _, a := range admissions {
		admissionByID[a.ID] = a
	}

	planIDs := make([]uuid.UUID, 0, len(plans))
	for i := range plans {
		planIDs = append(planIDs, plans[i].ID)
	}
	rows, err := s.repo.FindDietPlanMenus(planIDs)
	if err != nil {
		return nil, err
	}
	rowsByPlan := make(map[uuid.UUID][]models.DietPlanMenu, len(plans))
	for _, row := range rows {
		rowsByPlan[row.DietPlanID] = append(rowsByPlan[row.DietPlanID], row)
	}

	resp := make([]PortalDietChartResponse, 0, len(plans))
	for i := range plans {
		plan := &plans[i]
		chart := PortalDietChartResponse{
			ID:                  plan.ID.String(),
			AdmissionID:         plan.AdmissionID.String(),
			DietType:            plan.DietType,
			Pathya:              plan.Pathya,
			Apathya:             plan.Apathya,
			SpecialInstructions: plan.SpecialInstructions,
			StartDate:           plan.StartDate.Format("2006-01-02"),
			EndDate:             plan.EndDate.Format("2006-01-02"),
			IsActive:            plan.IsActive,
			CancellationReason:  plan.CancellationReason,
			OrderedByName:       plan.OrderedByUser.FullName,
			Days:                buildPortalDietDays(*plan, rowsByPlan[plan.ID]),
		}
		if adm, ok := admissionByID[plan.AdmissionID]; ok {
			chart.AdmissionNo = adm.AdmissionNo
			if adm.Bed != nil {
				chart.BedNo = adm.Bed.BedNo
				chart.WardName = adm.Bed.Ward.Name
			}
		}
		resp = append(resp, chart)
	}
	return resp, nil
}

var portalMealOrder = []string{
	models.MealTypeBreakfast,
	models.MealTypeLunch,
	models.MealTypeDinner,
	models.MealTypeSnacks,
}

// buildPortalDietDays expands the plan window and groups the saved menu rows
// into day → meal → group → item text.
func buildPortalDietDays(plan models.DietPlan, rows []models.DietPlanMenu) []PortalDietDayResponse {
	start := time.Date(plan.StartDate.Year(), plan.StartDate.Month(), plan.StartDate.Day(), 0, 0, 0, 0, time.UTC)
	end := time.Date(plan.EndDate.Year(), plan.EndDate.Month(), plan.EndDate.Day(), 0, 0, 0, 0, time.UTC)
	totalDays := int(end.Sub(start).Hours()/24) + 1
	if totalDays < 1 {
		totalDays = 1
	}
	if totalDays > 366 {
		totalDays = 366
	}

	days := make([]PortalDietDayResponse, 0, totalDays)
	for dayNo := 1; dayNo <= totalDays; dayNo++ {
		day := PortalDietDayResponse{
			DayNo: dayNo,
			Date:  start.AddDate(0, 0, dayNo-1).Format("2006-01-02"),
			Meals: []PortalDietMealResponse{},
		}
		for _, mealType := range portalMealOrder {
			groupOrder := []string{}
			byGroup := map[string]*PortalDietGroupResponse{}
			for i := range rows {
				row := rows[i]
				if row.DayNo != dayNo || row.MealType != mealType {
					continue
				}
				key := row.GroupID.String()
				group, ok := byGroup[key]
				if !ok {
					group = &PortalDietGroupResponse{
						GroupCode: row.GroupCode,
						GroupName: row.GroupName,
						Items:     []string{},
					}
					byGroup[key] = group
					groupOrder = append(groupOrder, key)
				}
				if row.ItemName != "" {
					group.Items = append(group.Items, row.ItemName)
				}
			}
			if len(groupOrder) == 0 {
				continue
			}
			meal := PortalDietMealResponse{MealType: mealType, Groups: make([]PortalDietGroupResponse, 0, len(groupOrder))}
			for _, key := range groupOrder {
				meal.Groups = append(meal.Groups, *byGroup[key])
			}
			day.Meals = append(day.Meals, meal)
		}
		days = append(days, day)
	}
	return days
}
