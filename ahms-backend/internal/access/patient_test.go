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
		// 4. another doctor's appointment
		{"other doctor appointment", PatientRelations{Appointments: []Appointment{{DoctorID: doctorB, Status: models.AppointmentScheduled}}}, doctorA, false},
		// 5. same department is irrelevant
		{"same department doctor", PatientRelations{Appointments: []Appointment{apptA}}, doctorC, false},
		// 6/7. cancelled appointment and cancelled/rejected referral
		{"cancelled appointment", PatientRelations{Appointments: []Appointment{{DoctorID: doctorA, Status: models.AppointmentCancelled}}}, doctorA, false},
		{"cancelled referral", PatientRelations{Referrals: []Referral{{PreferredDoctorID: &doctorA, Status: models.ReferralCancelled}}}, doctorA, false},
		{"rejected referral", PatientRelations{Referrals: []Referral{{PreferredDoctorID: &doctorA, Status: models.ReferralRejected}}}, doctorA, false},
		// referral with no preferred doctor grants nobody
		{"referral without preferred doctor", PatientRelations{Referrals: []Referral{{Status: models.ReferralCreated}}}, doctorB, false},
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
	} {
		if !strings.Contains(clause, want) {
			t.Errorf("SQL clause missing %q", want)
		}
	}
	if strings.Contains(clause, "department") {
		t.Error("department membership must never appear in the patient access predicate")
	}
	if len(args) != 9 {
		t.Fatalf("expected 9 bind arguments, got %d: %v", len(args), args)
	}
	if args[0] != doctorID || args[2] != doctorID || args[3] != doctorID {
		t.Fatalf("doctor id must be bound for appointment, encounter and referral; got %v", args)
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
