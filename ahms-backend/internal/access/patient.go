// Package access centralizes patient-level authorization for doctors.
//
// Rule (enforced in SQL, never only in the UI): a doctor may access a patient
// only when a legitimate direct care relationship exists —
//   A. an appointment assigned to that doctor (not CANCELLED), or
//   B. an encounter linked to that doctor, or
//   C. a referral whose PreferredDoctorID is that doctor and whose status is
//      an authorized workflow state.
//
// Department membership alone never grants access. A referral to Doctor B
// must never be readable by every doctor in Doctor B's department.
package access

import (
	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// ReferralAccessStatuses are the referral states that grant the preferred
// doctor patient access. CREATED through CONSULTATION_STARTED are active;
// COMPLETED preserves historical clinical access for the doctor who handled
// the referral. REJECTED and CANCELLED are revocations and deliberately
// absent, so access stops as soon as the referral is cancelled/rejected.
var ReferralAccessStatuses = []string{
	models.ReferralCreated,
	models.ReferralReceived,
	models.ReferralAccepted,
	models.ReferralConsultationStarted,
	models.ReferralCompleted,
}

// Appointment models the appointment relationship used by the policy
// evaluator. It mirrors the columns checked by PatientAccessClause.
type Appointment struct {
	DoctorID uuid.UUID
	Status   string
}

// Encounter models the encounter relationship used by the policy evaluator.
type Encounter struct {
	DoctorID uuid.UUID
}

// Referral models the referral relationship used by the policy evaluator.
type Referral struct {
	PreferredDoctorID *uuid.UUID
	Status            string
}

// PatientRelations is a doctor-independent snapshot of a patient's care
// relationships. It is used by the policy evaluator in tests and documents
// exactly which data the SQL predicate relies on.
type PatientRelations struct {
	Appointments []Appointment
	Encounters   []Encounter
	Referrals    []Referral
}

// CanAccessPatient evaluates the same policy as PatientAccessClause against
// an in-memory relationship snapshot. It is the single source of truth for
// the authorization rule in tests; repositories enforce it in the database.
func CanAccessPatient(doctorID uuid.UUID, rel PatientRelations) bool {
	if doctorID == uuid.Nil {
		return false
	}
	for _, appt := range rel.Appointments {
		if appt.DoctorID == doctorID && appt.Status != models.AppointmentCancelled {
			return true
		}
	}
	for _, enc := range rel.Encounters {
		if enc.DoctorID == doctorID {
			return true
		}
	}
	for _, ref := range rel.Referrals {
		if ref.PreferredDoctorID == nil || *ref.PreferredDoctorID != doctorID {
			continue
		}
		for _, status := range ReferralAccessStatuses {
			if ref.Status == status {
				return true
			}
		}
	}
	return false
}

// PatientAccessClause returns a SQL fragment (and its bind arguments) that is
// true only for patients the given doctor is authorized to access.
//
// patientColumn MUST be an internal, hard-coded column expression such as
// "patients.id" or "bills.patient_id"; it is concatenated into SQL and is
// never taken from user input.
func PatientAccessClause(patientColumn string, doctorID uuid.UUID) (string, []interface{}) {
	clause := `(
		EXISTS (SELECT 1 FROM appointments appt
			WHERE appt.patient_id = ` + patientColumn + `
			AND appt.doctor_id = ? AND appt.deleted_at IS NULL
			AND appt.status <> ?)
		OR EXISTS (SELECT 1 FROM encounters enc
			WHERE enc.patient_id = ` + patientColumn + `
			AND enc.doctor_id = ? AND enc.deleted_at IS NULL)
		OR EXISTS (SELECT 1 FROM referrals ref
			WHERE ref.patient_id = ` + patientColumn + `
			AND ref.preferred_doctor_id = ? AND ref.deleted_at IS NULL
			AND ref.status IN (?, ?, ?, ?, ?))
	)`

	args := []interface{}{
		doctorID,
		models.AppointmentCancelled,
		doctorID,
		doctorID,
		models.ReferralCreated,
		models.ReferralReceived,
		models.ReferralAccepted,
		models.ReferralConsultationStarted,
		models.ReferralCompleted,
	}
	return clause, args
}

// ApplyPatientAccess adds the doctor predicate to a GORM query when the
// caller is a doctor. Admin, receptionist and other staff roles keep their
// existing hospital-wide workflow unchanged.
func ApplyPatientAccess(q *gorm.DB, scope *models.DataScope, patientColumn string) *gorm.DB {
	if scope == nil || scope.DoctorID == nil {
		return q
	}
	clause, args := PatientAccessClause(patientColumn, *scope.DoctorID)
	return q.Where(clause, args...)
}
