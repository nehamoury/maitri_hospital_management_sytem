package websocket

import "encoding/json"

// eventPermissions maps every realtime event type to the permission a staff
// user must hold to see it. Nothing is pushed to a session that cannot read
// the matching module, so patient data on the wire stays role-appropriate.
var eventPermissions = map[string]string{
	"NEW_APPOINTMENT":     "appointment.view",
	"appointment_updated": "appointment.view",
	"encounter_created":   "encounter.view",
	"encounter_updated":   "encounter.view",
	"PATIENT_REGISTERED":  "patient.view",
	"PATIENT_ADMITTED":    "admission.view",
	"BED_TRANSFERRED":     "admission.view",
	"PATIENT_DISCHARGED":  "admission.view",
	"ADMISSION_UPDATED":   "admission.view",
	"BILL_CREATED":        "billing.view",
	"BILL_PAYMENT":        "billing.view",
	"BILL_REFUND":         "billing.view",

	// IPD medication workflow.
	"IPD_MED_ORDER_CREATED":      "ipd.medication.order",
	"IPD_MED_ORDER_VERIFIED":     "ipd.medication.verify",
	"IPD_MED_ORDER_UPDATED":      "ipd.medication.order",
	"IPD_MED_ORDER_DISCONTINUED": "ipd.medication.order",
	"IPD_MED_ADMINISTERED":       "ipd.medication.administer",
	"REFERRAL_CREATED":           "referral.view",
	"REFERRAL_STATUS_UPDATED":    "referral.view",
}

// adminRoles receive the full operational stream.
var adminRoles = map[string]bool{
	"SUPER_ADMIN":    true,
	"HOSPITAL_ADMIN": true,
	"ADMIN":          true,
}

// AllowedEventTypes turns a role name and its permission names into the set
// of realtime event types that role may receive.
//
// Returns nil for full access (admin roles). An empty map means the user may
// receive no live events at all, which is the intended degraded state when
// the role's permissions cannot be loaded.
func AllowedEventTypes(roleName string, permissions []string) map[string]bool {
	if adminRoles[roleName] {
		return nil
	}
	permSet := make(map[string]bool, len(permissions))
	for _, p := range permissions {
		permSet[p] = true
	}
	allowed := make(map[string]bool, len(eventPermissions))
	for eventType, permission := range eventPermissions {
		if permSet[permission] {
			allowed[eventType] = true
		}
	}
	return allowed
}

// messageType extracts the "type" field from a JSON event payload.
func messageType(message []byte) string {
	var payload struct {
		Type string `json:"type"`
	}
	if err := json.Unmarshal(message, &payload); err != nil {
		return ""
	}
	return payload.Type
}
