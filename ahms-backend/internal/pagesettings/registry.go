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
	PageProgressNotes     = "progress_notes"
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
	PageOnlineBooking     = "online_booking"
)

// Definition is immutable code-owned metadata for a toggleable module.
// Enabled state is stored only in PostgreSQL.
type Definition struct {
	Key         string
	Name        string
	RoutePath   string
	Category    string
	Description string
	// DisabledByDefault seeds the row as disabled. Used for features the
	// hospital must explicitly launch (public online booking).
	DisabledByDefault bool
}

// Definitions is the complete supported application registry, including the
// public website. Detail
// and create routes inherit their parent module (for example patient detail
// and /patients/new both use PagePatients). Authentication, account profile,
// Page Management itself, health and other essential system endpoints are
// intentionally not toggleable, preventing administrative lockout.
var Definitions = []Definition{
	{Key: PageDashboard, Name: "Dashboard", RoutePath: "/admin", Category: "Overview", Description: "Hospital overview, activity and operational summary."},
	{Key: PagePatients, Name: "Patients", RoutePath: "/admin/patients", Category: "Clinical", Description: "Patient registry, profiles, timeline and documents."},
	{Key: PageAppointments, Name: "Appointments", RoutePath: "/admin/appointments", Category: "Clinical", Description: "Appointment booking, calendar and check-in workflow."},
	{Key: PageOPD, Name: "OPD Encounters", RoutePath: "/admin/encounters", Category: "Clinical", Description: "OPD registration, queue and encounter workflow."},
	{Key: PageTokenBoard, Name: "Token Board", RoutePath: "/admin/token-board", Category: "Clinical", Description: "Live OPD token display board."},
	{Key: PageConsultations, Name: "Consultations", RoutePath: "/admin/encounters/:id/consultation", Category: "Clinical", Description: "Clinical and Ayurvedic consultation records."},
	{Key: PagePrescriptions, Name: "Prescriptions", RoutePath: "/admin/encounters/:id/prescriptions", Category: "Clinical", Description: "Prescription creation, review and print."},
	{Key: PageReferrals, Name: "Referrals", RoutePath: "/admin/referrals", Category: "Clinical", Description: "Inter-department referral workflow."},
	{Key: PageTreatmentPlans, Name: "Treatment Plans", RoutePath: "/admin/treatment-plans", Category: "Clinical", Description: "Panchakarma and procedure treatment plans."},
	{Key: PageTreatmentSessions, Name: "PT Sessions", RoutePath: "/admin/treatment-sessions", Category: "Clinical", Description: "Physiotherapy and procedure sessions: start, complete and record therapist notes."},
	{Key: PageProgressNotes, Name: "Progress Notes", RoutePath: "/admin/progress-notes", Category: "Clinical", Description: "Therapist progress notes and session observations across plans."},
	{Key: PageIPD, Name: "IPD Admissions", RoutePath: "/admin/admissions", Category: "Clinical", Description: "Admissions, clinical chart and discharge workflow."},
	{Key: PageWards, Name: "Wards & Beds", RoutePath: "/admin/wards", Category: "Clinical", Description: "Ward, room and bed availability management."},
	{Key: PageLaboratory, Name: "Laboratory", RoutePath: "/admin/lab", Category: "Clinical", Description: "Investigation catalog, orders, samples and reports."},
	{Key: PagePharmacy, Name: "Pharmacy", RoutePath: "/admin/pharmacy", Category: "Operations", Description: "Medicine catalog, inventory and dispensing."},
	{Key: PageDiet, Name: "Diet & Kitchen", RoutePath: "/admin/diet", Category: "Operations", Description: "Diet plans, kitchen sheets and meal delivery."},
	{Key: PageBilling, Name: "Billing", RoutePath: "/admin/billing", Category: "Operations", Description: "Invoices, payments and refunds."},
	{Key: PageReports, Name: "Reports", RoutePath: "/admin/reports", Category: "Operations", Description: "Operational, clinical and financial reports."},
	{Key: PageDoctors, Name: "Doctors", RoutePath: "/admin/doctors", Category: "Administration", Description: "Doctor profiles and clinical assignments."},
	{Key: PageDepartments, Name: "Departments", RoutePath: "/admin/departments", Category: "Administration", Description: "Hospital department master data."},
	{Key: PageStaffUsers, Name: "Staff Users", RoutePath: "/admin/users", Category: "Administration", Description: "Staff accounts and status management."},
	{Key: PageRoles, Name: "Roles & Permissions", RoutePath: "/admin/roles", Category: "Administration", Description: "Role-based permission configuration."},
	{Key: PageAuditLogs, Name: "Audit Logs", RoutePath: "/admin/audit", Category: "Administration", Description: "Immutable system activity history."},
	{Key: PagePatientPortal, Name: "Patient Portal", RoutePath: "/portal", Category: "Portal", Description: "Patient-facing portal login and self-service features."},
	{Key: PageOnlineBooking, Name: "Online Appointment Booking", RoutePath: "/appointment", Category: "Public Website", Description: "Public website book-appointment page, call-to-action buttons and the unauthenticated booking API.", DisabledByDefault: true},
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
