package doctorleaves_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/ahms/backend/internal/doctorleaves"
	"github.com/ahms/backend/internal/models"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// Ownership rules are a mix of route permissions (middleware) and handler
// guards. The handler guards are tested here with the same context values
// the real middleware installs: user_id, role_name and a *models.DataScope
// whose DoctorID is only populated for doctor roles.
//
// Runs against the real PostgreSQL engine using a transaction that is always
// rolled back, so existing hospital data is never modified.
func testDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(postgres.Open("host=localhost port=5432 user=postgres password=postgres dbname=postgres sslmode=disable"), &gorm.Config{})
	if err != nil {
		t.Skipf("test database unavailable: %v", err)
	}
	return db
}

type fixture struct {
	tx        *gorm.DB
	handler   *doctorleaves.Handler
	roleID    uuid.UUID
	adminID   uuid.UUID
	userA     uuid.UUID
	userB     uuid.UUID
	doctorA   models.Doctor
	doctorB   models.Doctor
	schedA    models.DoctorSchedule
	schedB    models.DoctorSchedule
}

func setupFixture(t *testing.T) *fixture {
	t.Helper()
	db := testDB(t)
	tx := db.Begin()
	if tx.Error != nil {
		t.Fatalf("begin transaction: %v", tx.Error)
	}
	t.Cleanup(func() { _ = tx.Rollback() })

	suffix := uuid.NewString()[:8]
	var roleIDStr string
	if err := tx.Table("roles").Where("name = ?", models.RoleDoctor).Select("id").Scan(&roleIDStr).Error; err != nil {
		t.Fatalf("find doctor role: %v", err)
	}
	roleID, err := uuid.Parse(roleIDStr)
	if err != nil {
		t.Fatalf("parse doctor role id: %v", err)
	}
	var adminRoleStr string
	if err := tx.Table("roles").Where("name = ?", models.RoleSuperAdmin).Select("id").Scan(&adminRoleStr).Error; err != nil {
		t.Fatalf("find admin role: %v", err)
	}
	adminRoleID, err := uuid.Parse(adminRoleStr)
	if err != nil {
		t.Fatalf("parse admin role id: %v", err)
	}

	dept := models.Department{Code: "DLV" + suffix, Name: "Leave QA Dept " + suffix, Type: models.DepartmentTypeOPD, IsActive: true}
	if err := tx.Create(&dept).Error; err != nil {
		t.Fatalf("create department: %v", err)
	}

	makeUser := func(label string, role uuid.UUID) uuid.UUID {
		u := models.User{
			FullName:     "QA " + label,
			Email:        "qa." + label + "." + suffix + "@ahms.test",
			Mobile:       "9" + strings.ReplaceAll(uuid.NewString(), "-", "")[:9],
			PasswordHash: "test-hash",
			RoleID:       role,
			IsActive:     true,
		}
		if err := tx.Create(&u).Error; err != nil {
			t.Fatalf("create user: %v", err)
		}
		return u.ID
	}

	adminUser := makeUser("admin", adminRoleID)
	userA := makeUser("doca", roleID)
	userB := makeUser("docb", roleID)
	makeDoctor := func(userID uuid.UUID, label string) models.Doctor {
		d := models.Doctor{UserID: userID, DepartmentID: dept.ID, Specialization: "TEST", IsActive: true}
		if err := tx.Create(&d).Error; err != nil {
			t.Fatalf("create doctor: %v", err)
		}
		// Reload so User/Department associations are available to handlers.
		var reloaded models.Doctor
		if err := tx.Preload("User").Preload("Department").First(&reloaded, "id = ?", d.ID).Error; err != nil {
			t.Fatalf("reload doctor: %v", err)
		}
		_ = label
		return reloaded
	}
	doctorA := makeDoctor(userA, "A")
	doctorB := makeDoctor(userB, "B")

	repo := doctorleaves.NewRepository(tx)
	svc := doctorleaves.NewService(repo, tx)

	schedA := models.DoctorSchedule{DoctorID: doctorA.ID, Weekday: 1, StartTime: "09:00", EndTime: "17:00", IsActive: true}
	schedB := models.DoctorSchedule{DoctorID: doctorB.ID, Weekday: 1, StartTime: "09:00", EndTime: "17:00", IsActive: true}
	for _, s := range []*models.DoctorSchedule{&schedA, &schedB} {
		if err := tx.Create(s).Error; err != nil {
			t.Fatalf("create schedule: %v", err)
		}
	}

	return &fixture{
		tx: tx, handler: doctorleaves.NewHandler(svc), roleID: roleID,
		adminID: adminUser, userA: userA, userB: userB,
		doctorA: doctorA, doctorB: doctorB, schedA: schedA, schedB: schedB,
	}
}

func (f *fixture) doctorScope(id uuid.UUID) *models.DataScope {
	return &models.DataScope{Role: models.RoleDoctor, DoctorID: &id}
}

func (f *fixture) adminScope() *models.DataScope {
	return &models.DataScope{Role: models.RoleSuperAdmin}
}

func router(userID uuid.UUID, role string, scope *models.DataScope, register func(*gin.Engine)) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) {
		c.Set("user_id", userID.String())
		c.Set("role_name", role)
		c.Set("data_scope", scope)
		c.Next()
	})
	register(r)
	return r
}

func request(t *testing.T, r *gin.Engine, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	w := httptest.NewRecorder()
	req := httptest.NewRequest(method, path, bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	return w
}

func TestDoctorCannotEditAnotherDoctorsSchedule(t *testing.T) {
	f := setupFixture(t)
	r := router(f.userA, models.RoleDoctor, f.doctorScope(f.doctorA.ID), func(r *gin.Engine) {
		r.PUT("/doctor-schedules/:id", f.handler.UpdateSchedule)
	})
	body := `{"weekday":1,"start_time":"10:00","end_time":"18:00","is_active":true}`
	w := request(t, r, http.MethodPut, "/doctor-schedules/"+f.schedB.ID.String(), body)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d: %s", w.Code, w.Body.String())
	}
	var row models.DoctorSchedule
	if err := f.tx.First(&row, "id = ?", f.schedB.ID).Error; err != nil {
		t.Fatal(err)
	}
	if row.StartTime != "09:00" {
		t.Fatalf("other doctor's schedule was modified: %+v", row)
	}
}

func TestDoctorCanEditOwnSchedule(t *testing.T) {
	f := setupFixture(t)
	r := router(f.userA, models.RoleDoctor, f.doctorScope(f.doctorA.ID), func(r *gin.Engine) {
		r.PUT("/doctor-schedules/:id", f.handler.UpdateSchedule)
	})
	body := `{"weekday":1,"start_time":"10:00","end_time":"18:00","is_active":true}`
	w := request(t, r, http.MethodPut, "/doctor-schedules/"+f.schedA.ID.String(), body)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
	var row models.DoctorSchedule
	if err := f.tx.First(&row, "id = ?", f.schedA.ID).Error; err != nil {
		t.Fatal(err)
	}
	if row.StartTime != "10:00" || row.EndTime != "18:00" {
		t.Fatalf("own schedule was not updated: %+v", row)
	}
}

func TestDoctorCannotDeleteAnotherDoctorsSession(t *testing.T) {
	f := setupFixture(t)
	r := router(f.userA, models.RoleDoctor, f.doctorScope(f.doctorA.ID), func(r *gin.Engine) {
		r.DELETE("/doctor-schedules/:id", f.handler.DeleteSchedule)
	})
	w := request(t, r, http.MethodDelete, "/doctor-schedules/"+f.schedB.ID.String(), "")
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d: %s", w.Code, w.Body.String())
	}
}

func TestDoctorScheduleWritesForceOwnDoctorID(t *testing.T) {
	f := setupFixture(t)
	r := router(f.userA, models.RoleDoctor, f.doctorScope(f.doctorA.ID), func(r *gin.Engine) {
		r.POST("/doctor-schedules", f.handler.CreateSchedule)
	})
	body := `{"doctor_id":"` + f.doctorB.ID.String() + `","weekday":3,"start_time":"09:00","end_time":"13:00","is_active":true}`
	w := request(t, r, http.MethodPost, "/doctor-schedules", body)
	if w.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", w.Code, w.Body.String())
	}
	var row models.DoctorSchedule
	if err := f.tx.Where("doctor_id = ? AND weekday = ?", f.doctorA.ID, 3).First(&row).Error; err != nil {
		t.Fatalf("session was not created for the authenticated doctor: %v", err)
	}
}

func TestDoctorReadEndpointsAreScopedToSelf(t *testing.T) {
	f := setupFixture(t)
	// Seed a leave owned by the other doctor.
	lv := models.DoctorLeave{
		DoctorID: f.doctorB.ID, LeaveType: models.LeaveTypeFullDay,
		FromDate: mustDate("2031-01-05"), ToDate: mustDate("2031-01-05"),
		Status: models.LeaveStatusApproved,
	}
	if err := f.tx.Create(&lv).Error; err != nil {
		t.Fatal(err)
	}

	cases := []struct {
		name, path string
		register   func(*gin.Engine)
	}{
		{"schedules", "/doctor-schedules?doctor_id=" + f.doctorB.ID.String(), func(r *gin.Engine) { r.GET("/doctor-schedules", f.handler.ListSchedules) }},
		{"leaves", "/doctor-leaves?doctor_id=" + f.doctorB.ID.String(), func(r *gin.Engine) { r.GET("/doctor-leaves", f.handler.ListLeaves) }},
		{"history", "/doctor-leaves/history?doctor_id=" + f.doctorB.ID.String(), func(r *gin.Engine) { r.GET("/doctor-leaves/history", f.handler.History) }},
		{"availability", "/doctor-availability?doctor_id=" + f.doctorB.ID.String() + "&from=2031-01-01&to=2031-01-10", func(r *gin.Engine) { r.GET("/doctor-availability", f.handler.Availability) }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := router(f.userA, models.RoleDoctor, f.doctorScope(f.doctorA.ID), tc.register)
			w := request(t, r, http.MethodGet, tc.path, "")
			if w.Code != http.StatusOK {
				t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
			}
			if strings.Contains(w.Body.String(), f.doctorB.ID.String()) {
				t.Fatalf("response leaked another doctor's data: %s", w.Body.String())
			}
		})
	}
}

func TestDoctorApplyLeaveForAnotherDoctorIsForcedToSelf(t *testing.T) {
	f := setupFixture(t)
	r := router(f.userA, models.RoleDoctor, f.doctorScope(f.doctorA.ID), func(r *gin.Engine) {
		r.POST("/doctor-leaves", f.handler.ApplyLeave)
	})
	body := `{"doctor_id":"` + f.doctorB.ID.String() + `","leave_type":"FULL_DAY","from_date":"2031-02-02","to_date":"2031-02-02","reason":"ownership test"}`
	w := request(t, r, http.MethodPost, "/doctor-leaves", body)
	if w.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", w.Code, w.Body.String())
	}
	var row models.DoctorLeave
	if err := f.tx.Where("reason = ?", "ownership test").First(&row).Error; err != nil {
		t.Fatal(err)
	}
	if row.DoctorID != f.doctorA.ID {
		t.Fatalf("leave was recorded for doctor %s instead of self", row.DoctorID)
	}
}

func TestDoctorApproveRejectAndReassignAreBlocked(t *testing.T) {
	f := setupFixture(t)
	lv := models.DoctorLeave{
		DoctorID: f.doctorA.ID, LeaveType: models.LeaveTypeFullDay,
		FromDate: mustDate("2031-03-03"), ToDate: mustDate("2031-03-03"),
		Status: models.LeaveStatusPending,
	}
	if err := f.tx.Create(&lv).Error; err != nil {
		t.Fatal(err)
	}
	r := router(f.userA, models.RoleDoctor, f.doctorScope(f.doctorA.ID), func(r *gin.Engine) {
		r.PUT("/doctor-leaves/:id/approve", f.handler.ApproveLeave)
		r.PUT("/doctor-leaves/:id/reject", f.handler.RejectLeave)
		r.PUT("/appointments/:id/reassign", f.handler.ReassignAppointment)
	})
	for _, path := range []string{
		"/doctor-leaves/" + lv.ID.String() + "/approve",
		"/doctor-leaves/" + lv.ID.String() + "/reject",
		"/appointments/" + uuid.NewString() + "/reassign",
	} {
		w := request(t, r, http.MethodPut, path, `{}`)
		if w.Code != http.StatusForbidden {
			t.Fatalf("%s: expected 403, got %d: %s", path, w.Code, w.Body.String())
		}
	}
}

func TestAdminCanStillManageAnyDoctorsSchedule(t *testing.T) {
	f := setupFixture(t)
	r := router(f.adminID, models.RoleSuperAdmin, f.adminScope(), func(r *gin.Engine) {
		r.PUT("/doctor-schedules/:id", f.handler.UpdateSchedule)
	})
	body := `{"weekday":1,"start_time":"08:00","end_time":"16:00","is_active":true}`
	w := request(t, r, http.MethodPut, "/doctor-schedules/"+f.schedB.ID.String(), body)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
	var row models.DoctorSchedule
	if err := f.tx.First(&row, "id = ?", f.schedB.ID).Error; err != nil {
		t.Fatal(err)
	}
	if row.StartTime != "08:00" {
		t.Fatalf("admin update was not persisted: %+v", row)
	}
}

func TestMyScheduleReturnsOnlyAuthenticatedDoctor(t *testing.T) {
	f := setupFixture(t)
	r := router(f.userA, models.RoleDoctor, f.doctorScope(f.doctorA.ID), func(r *gin.Engine) {
		r.GET("/doctor-schedules/me", f.handler.MySchedule)
	})
	w := request(t, r, http.MethodGet, "/doctor-schedules/me", "")
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
	var resp struct {
		Data struct {
			Doctor    map[string]any   `json:"doctor"`
			Schedules []map[string]any `json:"schedules"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if resp.Data.Doctor["id"] != f.doctorA.ID.String() {
		t.Fatalf("my schedule returned wrong doctor: %v", resp.Data.Doctor["id"])
	}
	for _, s := range resp.Data.Schedules {
		if s["doctor_id"] != f.doctorA.ID.String() {
			t.Fatalf("my schedule leaked another doctor's session: %v", s)
		}
	}
}

func mustDate(s string) time.Time {
	d, err := time.Parse("2006-01-02", s)
	if err != nil {
		panic(err)
	}
	return d
}
