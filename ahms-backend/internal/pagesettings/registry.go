// Package pagesettings implements the global staff-module availability
// switch. Stable keys in this registry are shared by the database, API,
// backend route guards, frontend route guards and navigation.
package pagesettings

// Stable page/module keys. Never derive these from labels or URLs.
const (
	PageDashboard         = "dashboard"
	PagePatients          = "patients"
	PageAppointments      = "appointments"
	PageOPD               = "opd"
	PageTokenBoard        = "token_board"
	PageConsultations     = "consultations"
	PagePrescriptions     = "prescriptions"
	PageReferrals         = "referrals"
	PageTreatmentPlans    = "treatment_plans"
	PageTreatmentSessions = "treatment_sessions"
	PageIPD               = "ipd_admissions"
	PageWards             = "wards_beds"
	PageLaboratory        = "laboratory"
	PagePharmacy          = "pharmacy"
	PageDiet              = "diet_kitchen"
	PageBilling           = "billing"
	PageReports           = "reports"
	PageDoctors           = "doctors"
	PageDepartments       = "departments"
	PageStaffUsers        = "staff_users"
	PageRoles             = "roles_permissions"
	PageAuditLogs         = "audit_logs"
	PagePatientPortal     = "patient_portal"
)

// Definition is immutable code-owned metadata for a toggleable module.
// Enabled state is stored only in PostgreSQL.
type Definition struct {
	Key         string
	Name        string
	RoutePath   string
	Category    string
	Description string
}

// Definitions is the complete supported staff application registry. Detail
// and create routes inherit their parent module (for example patient detail
// and /patients/new both use PagePatients). Authentication, account profile,
// Page Management itself, health and other essential system endpoints are
// intentionally not toggleable, preventing administrative lockout.
var Definitions = []Definition{
	{PageDashboard, "Dashboard", "/admin", "Overview", "Hospital overview, activity and operational summary."},
	{PagePatients, "Patients", "/admin/patients", "Clinical", "Patient registry, profiles, timeline and documents."},
	{PageAppointments, "Appointments", "/admin/appointments", "Clinical", "Appointment booking, calendar and check-in workflow."},
	{PageOPD, "OPD Encounters", "/admin/encounters", "Clinical", "OPD registration, queue and encounter workflow."},
	{PageTokenBoard, "Token Board", "/admin/token-board", "Clinical", "Live OPD token display board."},
	{PageConsultations, "Consultations", "/admin/encounters/:id/consultation", "Clinical", "Clinical and Ayurvedic consultation records."},
	{PagePrescriptions, "Prescriptions", "/admin/encounters/:id/prescriptions", "Clinical", "Prescription creation, review and print."},
	{PageReferrals, "Referrals", "/admin/referrals", "Clinical", "Inter-department referral workflow."},
	{PageTreatmentPlans, "Treatment Plans", "/admin/treatment-plans", "Clinical", "Panchakarma and procedure treatment plans."},
	{PageTreatmentSessions, "Therapist Sessions", "/admin/treatment-sessions", "Clinical", "Daily treatment session execution."},
	{PageIPD, "IPD Admissions", "/admin/admissions", "Clinical", "Admissions, clinical chart and discharge workflow."},
	{PageWards, "Wards & Beds", "/admin/wards", "Clinical", "Ward, room and bed availability management."},
	{PageLaboratory, "Laboratory", "/admin/lab", "Clinical", "Investigation catalog, orders, samples and reports."},
	{PagePharmacy, "Pharmacy", "/admin/pharmacy", "Operations", "Medicine catalog, inventory and dispensing."},
	{PageDiet, "Diet & Kitchen", "/admin/diet", "Operations", "Diet plans, kitchen sheets and meal delivery."},
	{PageBilling, "Billing", "/admin/billing", "Operations", "Invoices, payments and refunds."},
	{PageReports, "Reports", "/admin/reports", "Operations", "Operational, clinical and financial reports."},
	{PageDoctors, "Doctors", "/admin/doctors", "Administration", "Doctor profiles and clinical assignments."},
	{PageDepartments, "Departments", "/admin/departments", "Administration", "Hospital department master data."},
	{PageStaffUsers, "Staff Users", "/admin/users", "Administration", "Staff accounts and status management."},
	{PageRoles, "Roles & Permissions", "/admin/roles", "Administration", "Role-based permission configuration."},
	{PageAuditLogs, "Audit Logs", "/admin/audit", "Administration", "Immutable system activity history."},
	{PagePatientPortal, "Patient Portal", "/portal", "Portal", "Patient-facing portal login and self-service features."},
}

var definitionsByKey = func() map[string]Definition {
	out := make(map[string]Definition, len(Definitions))
	for _, definition := range Definitions {
		out[definition.Key] = definition
	}
	return out
}()

// DefinitionFor validates a stable module key.
func DefinitionFor(key string) (Definition, bool) {
	definition, ok := definitionsByKey[key]
	return definition, ok
}
