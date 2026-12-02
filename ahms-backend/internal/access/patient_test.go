package access

import (
	"strings"
	"testing"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

func TestCanAccessPatientPolicy(t *testing.T) {
	deptA, deptB := uuid.New(), uuid.New()
	_ = deptA // department membership is deliberately not part of the policy
	_ = deptB
	doctorA, doctorB, doctorC := uuid.New(), uuid.New(), uuid.New()
	patient := uuid.New()

	refToB := Referral{PreferredDoctorID: &doctorB, Status: models.ReferralCreated}
	apptA := Appointment{DoctorID: doctorA, Status: models.AppointmentScheduled}
	encA := Encounter{DoctorID: doctorA}

	cases := []struct {
		name  string
		rel   PatientRelations
		doc   uuid.UUID
		allow bool
	}{
		// 1. assigned appointment
		{"assigned appointment", PatientRelations{Appointments: []Appointment{apptA}}, doctorA, true},
		{"completed appointment", PatientRelations{Appointments: []Appointment{{DoctorID: doctorA, Status: models.AppointmentCompleted}}}, doctorA, true},
		// 2. own encounter
		{"own encounter", PatientRelations{Encounters: []Encounter{encA}}, doctorA, true},
		// 3. referral to the doctor in an active state
		{"active referral", PatientRelations{Referrals: []Referral{refToB}}, doctorB, true},
		{"completed referral keeps historical access", PatientRelations{Referrals: []Referral{{PreferredDoctorID: &doctorB, Status: models.ReferralCompleted}}}, doctorB, true},
		// 4. department-only active referral vs preferred-doctor isolation
		{"department-only active referral allows dept doctor", PatientRelations{DoctorDepartmentID: deptB, Referrals: []Referral{{ToDepartmentID: deptB, Status: models.ReferralCreated}}}, doctorC, true},
		{"department-only referral blocks other dept doctor", PatientRelations{DoctorDepartmentID: deptA, Referrals: []Referral{{ToDepartmentID: deptB, Status: models.ReferralCreated}}}, doctorA, false},
		{"department-only completed referral revokes access", PatientRelations{DoctorDepartmentID: deptB, Referrals: []Referral{{ToDepartmentID: deptB, Status: models.ReferralCompleted}}}, doctorC, false},
		{"department-only rejected referral revokes access", PatientRelations{DoctorDepartmentID: deptB, Referrals: []Referral{{ToDepartmentID: deptB, Status: models.ReferralRejected}}}, doctorC, false},
		{"department-only cancelled referral revokes access", PatientRelations{DoctorDepartmentID: deptB, Referrals: []Referral{{ToDepartmentID: deptB, Status: models.ReferralCancelled}}}, doctorC, false},
		{"specific doctor referral blocks same-dept colleague", PatientRelations{DoctorDepartmentID: deptB, Referrals: []Referral{{PreferredDoctorID: &doctorB, ToDepartmentID: deptB, Status: models.ReferralCreated}}}, doctorC, false},
		// 5. another doctor's appointment
		{"other doctor appointment", PatientRelations{Appointments: []Appointment{{DoctorID: doctorB, Status: models.AppointmentScheduled}}}, doctorA, false},
		// 6. same department is irrelevant without referral
		{"same department doctor", PatientRelations{DoctorDepartmentID: deptA, Appointments: []Appointment{apptA}}, doctorC, false},
		// 7. cancelled appointment and cancelled/rejected referral
		{"cancelled appointment", PatientRelations{Appointments: []Appointment{{DoctorID: doctorA, Status: models.AppointmentCancelled}}}, doctorA, false},
		{"cancelled referral", PatientRelations{Referrals: []Referral{{PreferredDoctorID: &doctorA, Status: models.ReferralCancelled}}}, doctorA, false},
		{"rejected referral", PatientRelations{Referrals: []Referral{{PreferredDoctorID: &doctorA, Status: models.ReferralRejected}}}, doctorA, false},
		// referral with no preferred doctor and no matching dept grants nobody
		{"referral without preferred doctor or dept", PatientRelations{Referrals: []Referral{{ToDepartmentID: deptB, Status: models.ReferralCreated}}}, doctorB, false},
		// 4. unassigned patient
		{"no relationship", PatientRelations{}, doctorA, false},
		{"nil doctor", PatientRelations{Appointments: []Appointment{apptA}}, uuid.Nil, false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_ = patient // fixture patient id is implicit; relationships are what matter
			if got := CanAccessPatient(tc.doc, tc.rel); got != tc.allow {
				t.Fatalf("CanAccessPatient(%s) = %v, want %v", tc.name, got, tc.allow)
			}
		})
	}
}

func TestPatientAccessClauseEnforcesAllThreeRelationships(t *testing.T) {
	doctorID := uuid.New()
	clause, args := PatientAccessClause("patients.id", doctorID)

	for _, want := range []string{
		"FROM appointments appt",
		"appt.doctor_id = ?",
		"appt.status <> ?",
		"FROM encounters enc",
		"enc.doctor_id = ?",
		"FROM referrals ref",
		"ref.preferred_doctor_id = ?",
		"ref.status IN (?, ?, ?, ?, ?)",
		"ref.preferred_doctor_id IS NULL",
		"ref.to_department_id = doc.department_id",
		"ref.status IN (?, ?, ?, ?)",
	} {
		if !strings.Contains(clause, want) {
			t.Errorf("SQL clause missing %q", want)
		}
	}
	if len(args) != 14 {
		t.Fatalf("expected 14 bind arguments, got %d: %v", len(args), args)
	}
	if args[0] != doctorID || args[2] != doctorID || args[3] != doctorID || args[9] != doctorID {
		t.Fatalf("doctor id must be bound for appointment, encounter, preferred referral and dept referral; got %v", args)
	}
	if args[1] != models.AppointmentCancelled {
		t.Fatalf("cancelled appointments must not grant access, got %v", args[1])
	}
	for i, status := range []string{
		models.ReferralCreated, models.ReferralReceived, models.ReferralAccepted,
		models.ReferralConsultationStarted, models.ReferralCompleted,
	} {
		if args[4+i] != status {
			t.Errorf("authorized referral status %d: got %v, want %s", i, args[4+i], status)
		}
	}
}
