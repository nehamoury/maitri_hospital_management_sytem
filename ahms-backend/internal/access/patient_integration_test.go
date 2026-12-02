package access_test

import (
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/ahms/backend/internal/access"
	"github.com/ahms/backend/internal/appointments"
	"github.com/ahms/backend/internal/dashboard"
	"github.com/ahms/backend/internal/encounters"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/patients"
	"github.com/ahms/backend/internal/referrals"
	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// These tests run against a real PostgreSQL database because the access
// policy lives in SQL. Every fixture is created inside a transaction that is
// rolled back, so the hospital's live data is never modified.
// Set AHMS_TEST_DB_DSN to override the local development database.
func testDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := os.Getenv("AHMS_TEST_DB_DSN")
	if dsn == "" {
		dsn = "host=localhost port=5432 user=postgres password=postgres dbname=postgres sslmode=disable"
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Skipf("test database unavailable: %v", err)
	}
	return db
}

type fixture struct {
	tx                 *gorm.DB
	deptA, deptB       models.Department
	docA, docB, docC, docSource models.Doctor
	patientApptA       models.Patient
	patientApptB       models.Patient // named Anjali — booked with Doctor B
	patientEncA        models.Patient
	patientRefA        models.Patient
	patientRefB        models.Patient
	patientNone        models.Patient
	apptB              models.Appointment
	encA               models.Encounter
	sourceRefA, sourceRefB models.Encounter
	refA, refB         models.Referral
	patientRepo        patients.Repository
	apptRepo           appointments.Repository
	encRepo            encounters.Repository
	refRepo            referrals.Repository
	dashboardRepo      dashboard.Repository
	registeredByUserID uuid.UUID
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
		t.Fatalf("parse doctor role id %q: %v", roleIDStr, err)
	}

	f := &fixture{tx: tx}
	f.deptA = models.Department{Code: "TSTA" + suffix, Name: "Test Dept A " + suffix, Type: models.DepartmentTypeOPD, IsActive: true}
	f.deptB = models.Department{Code: "TSTB" + suffix, Name: "Test Dept B " + suffix, Type: models.DepartmentTypeOPD, IsActive: true}
	for _, d := range []*models.Department{&f.deptA, &f.deptB} {
		if err := tx.Create(d).Error; err != nil {
			t.Fatalf("create department: %v", err)
		}
	}

	newDoctor := func(label string, dept models.Department) models.Doctor {
		user := models.User{
			FullName:     "Test Doctor " + label,
			Email:        "test." + label + "." + suffix + "@ahms.test",
			Mobile:       "9" + strings.ReplaceAll(uuid.NewString(), "-", "")[:9],
			PasswordHash: "test-hash",
			RoleID:       roleID,
			IsActive:     true,
		}
		if err := tx.Create(&user).Error; err != nil {
			t.Fatalf("create doctor user: %v", err)
		}
		doc := models.Doctor{
			UserID:         user.ID,
			DepartmentID:   dept.ID,
			Specialization: "TEST",
			IsActive:       true,
		}
		if err := tx.Create(&doc).Error; err != nil {
			t.Fatalf("create doctor: %v", err)
		}
		return doc
	}
	f.docA = newDoctor("A", f.deptA)
	f.docB = newDoctor("B", f.deptB)
	f.docC = newDoctor("C", f.deptB) // same department as Doctor B — must NOT inherit access
	f.docSource = newDoctor("SRC", f.deptA) // creates the source encounters for referrals
	f.registeredByUserID = f.docA.UserID

	f.patientRepo = patients.NewRepository(tx)
	f.apptRepo = appointments.NewRepository(tx, f.patientRepo)
	f.encRepo = encounters.NewRepository(tx)
	f.refRepo = referrals.NewRepository(tx)
	f.dashboardRepo = dashboard.NewRepository(tx)

	newPatient := func(name string) models.Patient {
		p := models.Patient{
			FullName:           name + " " + suffix,
			Gender:             "FEMALE",
			Mobile:             "8" + strings.ReplaceAll(uuid.NewString(), "-", "")[:9],
			RegistrationType:   models.RegistrationTypeWalkIn,
			RegisteredByUserID: f.registeredByUserID,
			IsActive:           true,
		}
		if err := f.patientRepo.CreateWithUHID(&p); err != nil {
			t.Fatalf("create patient %s: %v", name, err)
		}
		return p
	}
	f.patientApptA = newPatient("PatientAppointA")
	f.patientApptB = newPatient("Anjali")
	f.patientEncA = newPatient("PatientEncounterA")
	f.patientRefA = newPatient("PatientReferredA")
	f.patientRefB = newPatient("PatientReferredB")
	f.patientNone = newPatient("PatientUnassigned")

	day := time.Now().UTC().Truncate(24 * time.Hour)
	apptA := models.Appointment{PatientID: f.patientApptA.ID, DoctorID: f.docA.ID, AppointmentDate: day, Reason: "test A", BookedByUserID: f.registeredByUserID}
	if err := f.apptRepo.CreateWithToken(&apptA, &f.deptA.ID); err != nil {
		t.Fatalf("create appointment A: %v", err)
	}
	f.apptB = models.Appointment{PatientID: f.patientApptB.ID, DoctorID: f.docB.ID, AppointmentDate: day, Reason: "test B", BookedByUserID: f.registeredByUserID}
	if err := f.apptRepo.CreateWithToken(&f.apptB, &f.deptB.ID); err != nil {
		t.Fatalf("create appointment B: %v", err)
	}

	newEncounter := func(patient models.Patient, doctor models.Doctor) models.Encounter {
		e := models.Encounter{
			PatientID:       patient.ID,
			DepartmentID:    doctor.DepartmentID,
			DoctorID:        doctor.ID,
			EncounterType:   models.EncounterTypeOPD,
			VisitType:       models.VisitTypeNew,
			VisitDate:       day,
			Status:          models.EncounterRegistered,
			CreatedByUserID: f.registeredByUserID,
		}
		if err := f.encRepo.CreateWithToken(&e); err != nil {
			t.Fatalf("create encounter for %s: %v", patient.FullName, err)
		}
		return e
	}
	f.encA = newEncounter(f.patientEncA, f.docA)
	f.sourceRefA = newEncounter(f.patientRefA, f.docSource)
	f.sourceRefB = newEncounter(f.patientRefB, f.docSource)

	f.refA = models.Referral{
		PatientID:         f.patientRefA.ID,
		SourceEncounterID: f.sourceRefA.ID,
		FromDepartmentID:  f.deptA.ID,
		ToDepartmentID:    f.deptA.ID,
		PreferredDoctorID: &f.docA.ID,
		Reason:            "test referral to A",
		ReferredByUserID:  f.registeredByUserID,
	}
	if err := f.refRepo.CreateWithNumber(&f.refA); err != nil {
		t.Fatalf("create referral A: %v", err)
	}
	f.refB = models.Referral{
		PatientID:         f.patientRefB.ID,
		SourceEncounterID: f.sourceRefB.ID,
		FromDepartmentID:  f.deptA.ID,
		ToDepartmentID:    f.deptB.ID,
		PreferredDoctorID: &f.docB.ID,
		Reason:            "test referral to B",
		ReferredByUserID:  f.registeredByUserID,
	}
	if err := f.refRepo.CreateWithNumber(&f.refB); err != nil {
		t.Fatalf("create referral B: %v", err)
	}
	return f
}

func scope(doctorID uuid.UUID) *models.DataScope {
	return &models.DataScope{Role: models.RoleDoctor, DoctorID: &doctorID}
}

func idSet(ids ...uuid.UUID) map[uuid.UUID]bool {
	m := make(map[uuid.UUID]bool, len(ids))
	for _, id := range ids {
		m[id] = true
	}
	return m
}

func patientIDs(list []models.Patient) map[uuid.UUID]bool {
	m := make(map[uuid.UUID]bool, len(list))
	for _, p := range list {
		m[p.ID] = true
	}
	return m
}

// assertFixtureVisibility only checks the patients created by this fixture;
// pre-existing data in the development database is irrelevant.
func assertFixtureVisibility(t *testing.T, label string, got map[uuid.UUID]bool, fixture map[uuid.UUID]bool, want map[uuid.UUID]bool) {
	t.Helper()
	for id := range fixture {
		if want[id] && !got[id] {
			t.Errorf("%s: expected fixture patient %s to be visible", label, id)
		}
		if !want[id] && got[id] {
			t.Errorf("%s: fixture patient %s must NOT be visible", label, id)
		}
	}
}

func fixturePatients(f *fixture) map[uuid.UUID]bool {
	return idSet(f.patientApptA.ID, f.patientApptB.ID, f.patientEncA.ID, f.patientRefA.ID, f.patientRefB.ID, f.patientNone.ID)
}

func TestDoctorPatientVisibilityRules(t *testing.T) {
	f := setupFixture(t)
	universe := fixturePatients(f)

	t.Run("scenarios_1_2_3_own_appointment_encounter_and_referral", func(t *testing.T) {
		list, err := f.patientRepo.FindAll("", scope(f.docA.ID))
		if err != nil {
			t.Fatalf("find patients for doctor A: %v", err)
		}
		assertFixtureVisibility(t, "doctor A", patientIDs(list), universe,
			idSet(f.patientApptA.ID, f.patientEncA.ID, f.patientRefA.ID))
	})

	t.Run("scenarios_4_5_no_cross_doctor_or_cross_department_access", func(t *testing.T) {
		list, err := f.patientRepo.FindAll("", scope(f.docB.ID))
		if err != nil {
			t.Fatalf("find patients for doctor B: %v", err)
		}
		assertFixtureVisibility(t, "doctor B", patientIDs(list), universe,
			idSet(f.patientApptB.ID, f.patientRefB.ID))

		listC, err := f.patientRepo.FindAll("", scope(f.docC.ID))
		if err != nil {
			t.Fatalf("find patients for doctor C: %v", err)
		}
		assertFixtureVisibility(t, "doctor C (same department as B)", patientIDs(listC), universe, idSet())
	})

	t.Run("scenarios_7_8_patient_profile_by_id", func(t *testing.T) {
		cases := []struct {
			name    string
			patient models.Patient
			doc     uuid.UUID
			allowed bool
		}{
			{"own appointment", f.patientApptA, f.docA.ID, true},
			{"own encounter", f.patientEncA, f.docA.ID, true},
			{"own referral", f.patientRefB, f.docB.ID, true},
			{"other doctor appointment", f.patientApptB, f.docA.ID, false},
			{"same department without relationship", f.patientRefB, f.docC.ID, false},
			{"no relationship", f.patientNone, f.docA.ID, false},
		}
		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				_, err := f.patientRepo.FindByID(tc.patient.ID, scope(tc.doc))
				if tc.allowed && err != nil {
					t.Fatalf("expected access, got %v", err)
				}
				if !tc.allowed && !errors.Is(err, patients.ErrNotFound) {
					t.Fatalf("expected ErrNotFound, got %v", err)
				}
			})
		}
	})

	t.Run("scenarios_15_16_search_respects_scope", func(t *testing.T) {
		list, err := f.patientRepo.FindAll("Anjali", scope(f.docA.ID))
		if err != nil {
			t.Fatalf("search as doctor A: %v", err)
		}
		assertFixtureVisibility(t, "doctor A searching Anjali", patientIDs(list), universe, idSet())

		listB, err := f.patientRepo.FindAll("Anjali", scope(f.docB.ID))
		if err != nil {
			t.Fatalf("search as doctor B: %v", err)
		}
		assertFixtureVisibility(t, "doctor B searching Anjali", patientIDs(listB), universe, idSet(f.patientApptB.ID))
	})

	t.Run("scenario_17_cancelled_appointment_policy", func(t *testing.T) {
		if err := f.tx.Model(&models.Appointment{}).Where("id = ?", f.apptB.ID).Update("status", models.AppointmentCancelled).Error; err != nil {
			t.Fatalf("cancel appointment: %v", err)
		}
		// Doctor B still sees the patient because the active referral is an
		// independent authorization.
		list, err := f.patientRepo.FindAll("", scope(f.docB.ID))
		if err != nil {
			t.Fatalf("find after cancellation: %v", err)
		}
		assertFixtureVisibility(t, "after appointment cancellation", patientIDs(list), universe, idSet(f.patientRefB.ID))
	})
}

func TestAppointmentAccessControl(t *testing.T) {
	f := setupFixture(t)

	apptsA, err := f.apptRepo.FindAll(nil, nil, nil, scope(f.docA.ID))
	if err != nil {
		t.Fatalf("list appointments doctor A: %v", err)
	}
	for _, a := range apptsA {
		if a.ID == f.apptB.ID {
			t.Fatal("doctor A saw doctor B's appointment in the list")
		}
	}
	if _, err := f.apptRepo.FindByID(f.apptB.ID, scope(f.docA.ID)); !errors.Is(err, appointments.ErrNotFound) {
		t.Fatalf("doctor A must not open doctor B's appointment by ID, got %v", err)
	}
	if _, err := f.apptRepo.FindByID(f.apptB.ID, scope(f.docB.ID)); err != nil {
		t.Fatalf("doctor B should open own appointment, got %v", err)
	}
}

func TestEncounterAccessControl(t *testing.T) {
	f := setupFixture(t)
	if _, err := f.encRepo.FindByID(f.encA.ID, scope(f.docA.ID)); err != nil {
		t.Fatalf("doctor A should open own encounter, got %v", err)
	}
	if _, err := f.encRepo.FindByID(f.encA.ID, scope(f.docB.ID)); !errors.Is(err, encounters.ErrNotFound) {
		t.Fatalf("doctor B must not open doctor A's encounter, got %v", err)
	}
}

func TestReferralAccessControl(t *testing.T) {
	f := setupFixture(t)
	statuses := access.ReferralAccessStatuses

	incomingB, err := f.refRepo.FindIncoming(f.deptB.ID, statuses, scope(f.docB.ID))
	if err != nil {
		t.Fatalf("incoming for doctor B: %v", err)
	}
	found := false
	for _, r := range incomingB {
		if r.ID == f.refB.ID {
			found = true
		}
	}
	if !found {
		t.Fatal("preferred doctor B must see the referral addressed to them")
	}

	incomingC, err := f.refRepo.FindIncoming(f.deptB.ID, statuses, scope(f.docC.ID))
	if err != nil {
		t.Fatalf("incoming for doctor C: %v", err)
	}
	for _, r := range incomingC {
		if r.ID == f.refB.ID {
			t.Fatal("doctor C must NOT see a referral to doctor B just because they share a department")
		}
	}
	if _, err := f.refRepo.FindByID(f.refB.ID, scope(f.docC.ID)); !errors.Is(err, referrals.ErrNotFound) {
		t.Fatalf("doctor C must not open referral detail by ID, got %v", err)
	}

	// Revocation removes access; completion preserves historical access.
	if _, err := f.refRepo.UpdateStatus(f.refB.ID, models.ReferralCancelled, nil); err != nil {
		t.Fatalf("cancel referral: %v", err)
	}
	if _, err := f.refRepo.FindByID(f.refB.ID, scope(f.docB.ID)); !errors.Is(err, referrals.ErrNotFound) {
		t.Fatalf("cancelled referral must revoke access, got %v", err)
	}
	if _, err := f.refRepo.UpdateStatus(f.refB.ID, models.ReferralCompleted, nil); err != nil {
		t.Fatalf("complete referral: %v", err)
	}
	if _, err := f.refRepo.FindByID(f.refB.ID, scope(f.docB.ID)); err != nil {
		t.Fatalf("completed referral must preserve historical access, got %v", err)
	}
}

func TestDepartmentOnlyReferralAccessControl(t *testing.T) {
	f := setupFixture(t)

	// Create a department-only referral to deptB with PreferredDoctorID = nil.
	deptPatient := models.Patient{
		FullName:           "Dept Only Referral Patient",
		Gender:             "FEMALE",
		Age:                32,
		Mobile:             "98" + strings.ReplaceAll(uuid.NewString(), "-", "")[:8],
		RegistrationType:   models.RegistrationTypeWalkIn,
		RegisteredByUserID: f.registeredByUserID,
		IsActive:           true,
	}
	if err := f.patientRepo.CreateWithUHID(&deptPatient); err != nil {
		t.Fatalf("create dept patient: %v", err)
	}
	sourceEnc := models.Encounter{
		PatientID:       deptPatient.ID,
		DoctorID:        f.docSource.ID,
		DepartmentID:    f.deptA.ID,
		VisitDate:       time.Now(),
		Status:          models.EncounterInConsultation,
		CreatedByUserID: f.registeredByUserID,
	}
	if err := f.tx.Create(&sourceEnc).Error; err != nil {
		t.Fatalf("create source encounter: %v", err)
	}
	deptRef := models.Referral{
		PatientID:         deptPatient.ID,
		SourceEncounterID: sourceEnc.ID,
		FromDepartmentID:  f.deptA.ID,
		ToDepartmentID:    f.deptB.ID,
		PreferredDoctorID: nil,
		Reason:            "Kayachikitsa opinion",
		Priority:          models.ReferralPriorityUrgent,
		ReferredByUserID:  f.registeredByUserID,
	}
	if err := f.refRepo.CreateWithNumber(&deptRef); err != nil {
		t.Fatalf("create dept referral: %v", err)
	}

	// Both docB and docC (active in deptB) must see the patient & referral while active.
	for _, doc := range []models.Doctor{f.docB, f.docC} {
		if _, err := f.patientRepo.FindByID(deptPatient.ID, scope(doc.ID)); err != nil {
			t.Fatalf("active dept doctor %s must access patient during active dept referral: %v", doc.ID, err)
		}
		if _, err := f.refRepo.FindByID(deptRef.ID, scope(doc.ID)); err != nil {
			t.Fatalf("active dept doctor %s must access active dept referral: %v", doc.ID, err)
		}
	}

	// Doctor A (in deptA, no relationship with deptPatient) must NOT see the patient.
	if _, err := f.patientRepo.FindByID(deptPatient.ID, scope(f.docA.ID)); err == nil {
		t.Fatal("unrelated doctor A in deptA must NOT access deptB-referred patient")
	}

	// Rejecting, cancelling, or completing a department-only referral revokes access.
	for _, revokeStatus := range []string{models.ReferralRejected, models.ReferralCancelled, models.ReferralCompleted} {
		if _, err := f.refRepo.UpdateStatus(deptRef.ID, revokeStatus, nil); err != nil {
			t.Fatalf("update status %s: %v", revokeStatus, err)
		}
		if _, err := f.patientRepo.FindByID(deptPatient.ID, scope(f.docC.ID)); err == nil {
			t.Fatalf("status %s must revoke department-only referral patient access", revokeStatus)
		}
		if _, err := f.refRepo.FindByID(deptRef.ID, scope(f.docC.ID)); !errors.Is(err, referrals.ErrNotFound) {
			t.Fatalf("status %s must revoke department-only referral access, got %v", revokeStatus, err)
		}
	}
}

func TestReferralCreationValidation(t *testing.T) {
	f := setupFixture(t)
	badPatient := models.Referral{
		PatientID:         f.patientNone.ID,
		SourceEncounterID: f.encA.ID,
		FromDepartmentID:  f.deptA.ID,
		ToDepartmentID:    f.deptB.ID,
		Reason:            "mismatched patient",
		ReferredByUserID:  f.registeredByUserID,
	}
	if err := f.refRepo.CreateWithNumber(&badPatient); !errors.Is(err, referrals.ErrInvalidSourceEncounter) {
		t.Fatalf("expected ErrInvalidSourceEncounter, got %v", err)
	}

	mismatch := models.Referral{
		PatientID:         f.patientRefB.ID,
		SourceEncounterID: f.sourceRefB.ID,
		FromDepartmentID:  f.deptA.ID,
		ToDepartmentID:    f.deptB.ID,
		PreferredDoctorID: &f.docA.ID, // Doctor A is not in department B
		Reason:            "wrong preferred doctor department",
		ReferredByUserID:  f.registeredByUserID,
	}
	if err := f.refRepo.CreateWithNumber(&mismatch); !errors.Is(err, referrals.ErrPreferredDoctorDepartment) {
		t.Fatalf("expected ErrPreferredDoctorDepartment, got %v", err)
	}
}

func TestDashboardScoping(t *testing.T) {
	f := setupFixture(t)
	recent, err := f.dashboardRepo.RecentPatients(100, scope(f.docC.ID))
	if err != nil {
		t.Fatalf("recent patients: %v", err)
	}
	got := patientIDs(recent)
	for id := range fixturePatients(f) {
		if got[id] {
			t.Errorf("dashboard leaked fixture patient %s to an unauthorized doctor", id)
		}
	}
	count, err := f.dashboardRepo.CountPatientsRegisteredOn(time.Now(), scope(f.docC.ID))
	if err != nil {
		t.Fatalf("count patients: %v", err)
	}
	if count != 0 {
		t.Errorf("expected 0 authorized registrations today for doctor C, got %d", count)
	}
}

func TestAdminScopeStillSeesAllPatients(t *testing.T) {
	f := setupFixture(t)
	list, err := f.patientRepo.FindAll("", nil)
	if err != nil {
		t.Fatalf("admin patient list: %v", err)
	}
	got := patientIDs(list)
	assertFixtureVisibility(t, "admin (nil scope)", got, fixturePatients(f), fixturePatients(f))
}
