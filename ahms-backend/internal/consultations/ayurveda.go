package consultations

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/ahms/backend/internal/models"
)

// This file owns the structured Ashtavidha / Dashavidha data contract. The
// data lives inside Consultation.AyurvedaFields (JSONB) so no new migration
// is required. Older records used plain strings for these keys; they are
// preserved verbatim as `legacyValue` and never silently discarded.

const maxExaminationText = 500

// ashtavidhaOptions are doctor-validated default findings. They are options,
// never automatic diagnoses: nothing is preselected by the API or the UI.
var ashtavidhaOptions = map[string][]string{
	"nadi":    {"Vata", "Pitta", "Kapha", "Mixed", "Other"},
	"mutra":   {"Normal", "Frequency", "Burning", "Cloudy", "Dark", "Other"},
	"mala":    {"Normal", "Hard", "Loose", "Irregular", "Constipation", "Mucus", "Other"},
	"jihva":   {"Normal", "Coated", "Dry", "Pale", "Red", "Other"},
	"shabda":  {"Normal", "Hoarse", "Weak", "Clear", "Other"},
	"sparsha": {"Normal", "Warm", "Cold", "Dry", "Moist", "Tenderness", "Other"},
	"drik":    {"Normal", "Pale", "Redness", "Yellowish", "Other"},
	"aakruti": {"Normal", "Lean", "Weak", "Obese", "Distressed", "Other"},
}

var (
	doshaOptions      = []string{"Vata", "Pitta", "Kapha"}
	assessmentGrades  = []string{"Pravara", "Madhyama", "Avara"}
	vayaClassification = []string{"Bala", "Madhya", "Vriddha"}
)

// dashavidhaOptions describes allowed values for the structured fields.
// Pramana, Ahara Shakti and Vaya have their own shapes and are handled by
// dedicated sanitizers below.
var dashavidhaOptions = map[string][]string{
	"prakriti":       doshaOptions,
	"vikriti":        doshaOptions,
	"sara":           assessmentGrades,
	"samhanana":      assessmentGrades,
	"satmya":         assessmentGrades,
	"satva":          assessmentGrades,
	"vyayama_shakti": assessmentGrades,
}

// stringField reads an optional string from an examination object and applies
// the shared length limit.
func stringField(obj map[string]interface{}, key, path string) (string, error) {
	raw, ok := obj[key]
	if !ok || raw == nil {
		return "", nil
	}
	s, ok := raw.(string)
	if !ok {
		return "", fmt.Errorf("%s.%s must be a string", path, key)
	}
	s = strings.TrimSpace(s)
	if len(s) > maxExaminationText {
		return "", fmt.Errorf("%s.%s exceeds %d characters", path, key, maxExaminationText)
	}
	return s, nil
}

// sanitizeExaminationField validates one {selectedValues, otherValue, notes}
// object. A legacy plain string is deliberately kept as `legacyValue`.
func sanitizeExaminationField(section, key string, raw interface{}, allowed []string) (map[string]interface{}, error) {
	path := section + "." + key
	if s, ok := raw.(string); ok {
		out := map[string]interface{}{
			"selectedValues": []interface{}{},
			"otherValue":     "",
			"notes":          "",
		}
		if trimmed := strings.TrimSpace(s); trimmed != "" {
			out["legacyValue"] = trimmed
		}
		return out, nil
	}
	obj, ok := raw.(map[string]interface{})
	if !ok {
		return nil, fmt.Errorf("%s must be an object or a legacy string", path)
	}

	allowedSet := make(map[string]bool, len(allowed))
	for _, v := range allowed {
		allowedSet[v] = true
	}

	values := []interface{}{}
	seen := map[string]bool{}
	if rawValues, exists := obj["selectedValues"]; exists && rawValues != nil {
		list, ok := rawValues.([]interface{})
		if !ok {
			return nil, fmt.Errorf("%s.selectedValues must be an array", path)
		}
		for _, item := range list {
			s, ok := item.(string)
			if !ok {
				return nil, fmt.Errorf("%s.selectedValues must contain strings", path)
			}
			s = strings.TrimSpace(s)
			if s == "" || seen[s] {
				continue
			}
			if len(allowed) > 0 && !allowedSet[s] {
				return nil, fmt.Errorf("%s has invalid option %q", path, s)
			}
			seen[s] = true
			values = append(values, s)
		}
	}

	out := map[string]interface{}{"selectedValues": values}
	for _, key := range []string{"otherValue", "notes", "legacyValue"} {
		s, err := stringField(obj, key, path)
		if err != nil {
			return nil, err
		}
		if s != "" {
			out[key] = s
		}
	}
	// An empty custom value must never create a custom option.
	if other, ok := out["otherValue"].(string); ok && other == "" {
		delete(out, "otherValue")
	}
	return out, nil
}

func sanitizeSection(section string, raw interface{}, options map[string][]string) (interface{}, error) {
	obj, ok := raw.(map[string]interface{})
	if !ok {
		return raw, nil // preserve unknown legacy shapes untouched
	}
	out := make(map[string]interface{}, len(obj))
	for key, value := range obj {
		allowed := options[key]
		clean, err := sanitizeExaminationField(section, key, value, allowed)
		if err != nil {
			return nil, err
		}
		out[key] = clean
	}
	return out, nil
}

func sanitizePramana(raw interface{}) (interface{}, error) {
	obj, ok := raw.(map[string]interface{})
	if !ok {
		return raw, nil
	}
	for _, key := range []string{"height", "weight", "additional"} {
		if val, exists := obj[key]; exists && val != nil {
			s, ok := val.(string)
			if !ok {
				return nil, fmt.Errorf("dashavidha.pramana.%s must be a string", key)
			}
			s = strings.TrimSpace(s)
			if (key == "height" || key == "weight") && s != "" {
				f, err := strconv.ParseFloat(s, 64)
				if err != nil || f <= 0 {
					return nil, fmt.Errorf("dashavidha.pramana.%s must be a positive number", key)
				}
			}
		}
	}
	out := map[string]interface{}{}
	for _, key := range []string{"height", "weight", "additional", "notes", "legacyValue"} {
		s, err := stringField(obj, key, "dashavidha.pramana")
		if err != nil {
			return nil, err
		}
		if s != "" {
			out[key] = s
		}
	}
	return out, nil
}

func sanitizeAharaShakti(raw interface{}) (interface{}, error) {
	obj, ok := raw.(map[string]interface{})
	if !ok {
		return raw, nil
	}
	out := map[string]interface{}{}
	for _, key := range []string{"abhyarana", "jarana"} {
		val, exists := obj[key]
		if !exists || val == nil {
			continue
		}
		s, ok := val.(string)
		if !ok {
			return nil, fmt.Errorf("dashavidha.ahara_shakti.%s must be a string", key)
		}
		s = strings.TrimSpace(s)
		if s != "" && !contains(assessmentGrades, s) {
			return nil, fmt.Errorf("dashavidha.ahara_shakti has invalid %s %q", key, s)
		}
		if s != "" {
			out[key] = s
		}
	}
	for _, key := range []string{"notes", "legacyValue"} {
		s, err := stringField(obj, key, "dashavidha.ahara_shakti")
		if err != nil {
			return nil, err
		}
		if s != "" {
			out[key] = s
		}
	}
	return out, nil
}

func sanitizeVaya(raw interface{}) (interface{}, error) {
	obj, ok := raw.(map[string]interface{})
	if !ok {
		return raw, nil
	}
	out := map[string]interface{}{}
	if rawAge, exists := obj["age"]; exists && rawAge != nil {
		s, ok := rawAge.(string)
		if !ok {
			return nil, fmt.Errorf("dashavidha.vaya.age must be a string")
		}
		// The UI always includes the key even when age was not edited; an
		// empty value means "not documented", not invalid input.
		s = strings.TrimSpace(s)
		if s != "" {
			f, err := strconv.ParseFloat(s, 64)
			if err != nil || f < 0 {
				return nil, fmt.Errorf("dashavidha.vaya.age must be a non-negative number")
			}
			out["age"] = s
		}
	}
	if rawClass, exists := obj["classification"]; exists && rawClass != nil {
		s, ok := rawClass.(string)
		if !ok {
			return nil, fmt.Errorf("dashavidha.vaya.classification must be a string")
		}
		s = strings.TrimSpace(s)
		if s != "" && !contains(vayaClassification, s) {
			return nil, fmt.Errorf("dashavidha.vaya has invalid classification %q", s)
		}
		if s != "" {
			out["classification"] = s
		}
	}
	for _, key := range []string{"notes", "legacyValue"} {
		s, err := stringField(obj, key, "dashavidha.vaya")
		if err != nil {
			return nil, err
		}
		if s != "" {
			out[key] = s
		}
	}
	return out, nil
}

func contains(list []string, value string) bool {
	for _, v := range list {
		if v == value {
			return true
		}
	}
	return false
}

// SanitizeAyurvedaFields validates the nested examinations while leaving all
// other Ayurveda keys (and legacy string values) intact.
func SanitizeAyurvedaFields(af models.JSONB) (models.JSONB, error) {
	if len(af) == 0 {
		return af, nil
	}
	out := make(models.JSONB, len(af))
	for key, value := range af {
		out[key] = value
	}
	if raw, ok := af["ashtavidha"]; ok && raw != nil {
		clean, err := sanitizeSection("ashtavidha", raw, ashtavidhaOptions)
		if err != nil {
			return nil, err
		}
		out["ashtavidha"] = clean
	}
	if raw, ok := af["dashavidha"]; ok && raw != nil {
		// Pramana, Ahara Shakti and Vaya have dedicated shapes; exclude them
		// from the generic field sanitizer so their keys are not stripped.
		regularOptions := make(map[string][]string, len(dashavidhaOptions))
		for key, options := range dashavidhaOptions {
			regularOptions[key] = options
		}
		clean, err := sanitizeSection("dashavidha", raw, regularOptions)
		if err != nil {
			return nil, err
		}
		obj, isObject := clean.(map[string]interface{})
		if !isObject {
			out["dashavidha"] = clean
		} else {
			rawObj, _ := raw.(map[string]interface{})
			if rawPramana, exists := rawObj["pramana"]; exists {
				v, err := sanitizePramana(rawPramana)
				if err != nil {
					return nil, err
				}
				obj["pramana"] = v
			}
			if rawAhara, exists := rawObj["ahara_shakti"]; exists {
				v, err := sanitizeAharaShakti(rawAhara)
				if err != nil {
					return nil, err
				}
				obj["ahara_shakti"] = v
			}
			if rawVaya, exists := rawObj["vaya"]; exists {
				v, err := sanitizeVaya(rawVaya)
				if err != nil {
					return nil, err
				}
				obj["vaya"] = v
			}
			out["dashavidha"] = obj
		}
	}
	return out, nil
}

// MergeAyurvedaFields keeps section fields that were not supplied in a
// partial update. This prevents unrelated consultation edits from deleting
// a previously saved examination.
func MergeAyurvedaFields(existing, incoming models.JSONB) models.JSONB {
	if len(incoming) == 0 {
		return existing
	}
	out := make(models.JSONB, len(existing)+len(incoming))
	for k, v := range existing {
		out[k] = v
	}
	for k, v := range incoming {
		if k == "ashtavidha" || k == "dashavidha" {
			inMap, inOK := v.(map[string]interface{})
			if inOK {
				exMap, _ := out[k].(map[string]interface{})
				merged := make(map[string]interface{}, len(exMap)+len(inMap))
				for ek, ev := range exMap {
					merged[ek] = ev
				}
				for ik, iv := range inMap {
					merged[ik] = iv
				}
				out[k] = merged
				continue
			}
		}
		out[k] = v
	}
	return out
}
