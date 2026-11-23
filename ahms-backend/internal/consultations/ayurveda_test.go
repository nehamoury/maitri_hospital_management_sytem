package consultations

import (
	"strings"
	"testing"

	"github.com/ahms/backend/internal/models"
)

func sampleAyurvedaFields() models.JSONB {
	return models.JSONB{
		"prakriti": "Vata",
		"ashtavidha": map[string]interface{}{
			"nadi": map[string]interface{}{
				"selectedValues": []interface{}{"Vata", "Vata", "Pitta"},
				"otherValue":     "  ",
				"notes":          "thready pulse",
			},
			"mala": map[string]interface{}{
				"selectedValues": []interface{}{"Hard"},
				"notes":          "",
			},
		},
		"dashavidha": map[string]interface{}{
			"prakriti": map[string]interface{}{"selectedValues": []interface{}{"Vata", "Kapha"}},
			"sara":     map[string]interface{}{"selectedValues": []interface{}{"Madhyama"}},
			"pramana": map[string]interface{}{
				"height": "170", "weight": "65", "additional": "", "notes": "well built",
			},
			"ahara_shakti": map[string]interface{}{"abhyarana": "Pravara", "jarana": "Madhyama"},
			"vaya":         map[string]interface{}{"age": "35", "classification": "Madhya"},
		},
	}
}

func TestSanitizeAyurvedaFieldsStructured(t *testing.T) {
	out, err := SanitizeAyurvedaFields(sampleAyurvedaFields())
	if err != nil {
		t.Fatalf("sanitize: %v", err)
	}
	asht := out["ashtavidha"].(map[string]interface{})
	nadi := asht["nadi"].(map[string]interface{})
	vals := nadi["selectedValues"].([]interface{})
	if len(vals) != 2 || vals[0] != "Vata" || vals[1] != "Pitta" {
		t.Fatalf("expected de-duplicated Vata/Pitta, got %v", vals)
	}
	if _, ok := nadi["otherValue"]; ok {
		t.Fatal("blank Other value must not be saved")
	}
	if nadi["notes"] != "thready pulse" {
		t.Fatalf("notes lost: %v", nadi["notes"])
	}
	if out["prakriti"] != "Vata" {
		t.Fatal("unrelated ayurveda keys must be preserved")
	}
}

func TestSanitizeAyurvedaFieldsDashavidhaMeasurements(t *testing.T) {
	out, err := SanitizeAyurvedaFields(sampleAyurvedaFields())
	if err != nil {
		t.Fatalf("sanitize: %v", err)
	}
	dash := out["dashavidha"].(map[string]interface{})
	pramana := dash["pramana"].(map[string]interface{})
	if pramana["height"] != "170" || pramana["weight"] != "65" {
		t.Fatalf("measurements lost: %v", pramana)
	}
	ahara := dash["ahara_shakti"].(map[string]interface{})
	if ahara["abhyarana"] != "Pravara" || ahara["jarana"] != "Madhyama" {
		t.Fatalf("ahara shakti lost: %v", ahara)
	}
	vaya := dash["vaya"].(map[string]interface{})
	if vaya["age"] != "35" || vaya["classification"] != "Madhya" {
		t.Fatalf("vaya lost: %v", vaya)
	}
}

func TestSanitizeAyurvedaFieldsPreservesLegacyStrings(t *testing.T) {
	af := models.JSONB{
		"ashtavidha": map[string]interface{}{"nadi": "normal / uneven"},
		"dashavidha": map[string]interface{}{"sara": "old free text value"},
	}
	out, err := SanitizeAyurvedaFields(af)
	if err != nil {
		t.Fatalf("sanitize: %v", err)
	}
	nadi := out["ashtavidha"].(map[string]interface{})["nadi"].(map[string]interface{})
	if nadi["legacyValue"] != "normal / uneven" {
		t.Fatalf("legacy value discarded: %v", nadi)
	}
	sara := out["dashavidha"].(map[string]interface{})["sara"].(map[string]interface{})
	if sara["legacyValue"] != "old free text value" {
		t.Fatalf("legacy value discarded: %v", sara)
	}
}

func TestSanitizeAyurvedaFieldsValidation(t *testing.T) {
	cases := []struct {
		name string
		af   models.JSONB
	}{
		{"invalid option", models.JSONB{"ashtavidha": map[string]interface{}{"nadi": map[string]interface{}{"selectedValues": []interface{}{"Unknown"}}}}},
		{"invalid measurement", models.JSONB{"dashavidha": map[string]interface{}{"pramana": map[string]interface{}{"height": "abc"}}}},
		{"invalid classification", models.JSONB{"dashavidha": map[string]interface{}{"vaya": map[string]interface{}{"classification": "Unknown"}}}},
		{"long notes", models.JSONB{"ashtavidha": map[string]interface{}{"nadi": map[string]interface{}{"notes": strings.Repeat("a", 501)}}}},
		{"malformed section", models.JSONB{"ashtavidha": map[string]interface{}{"nadi": 42}}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := SanitizeAyurvedaFields(tc.af); err == nil {
				t.Fatal("expected validation error")
			}
		})
	}
}

func TestSanitizePristineFormIsAccepted(t *testing.T) {
	// The UI sends every field even when untouched, so a never-edited form
	// contains empty strings for measurements and Vaya age. That must save.
	af := models.JSONB{
		"ashtavidha": map[string]interface{}{
			"nadi":  map[string]interface{}{"selectedValues": []interface{}{}, "otherValue": "", "notes": ""},
			"mala":  map[string]interface{}{"selectedValues": []interface{}{}, "otherValue": "", "notes": ""},
			"drik":  map[string]interface{}{"selectedValues": []interface{}{}, "otherValue": "", "notes": ""},
		},
		"dashavidha": map[string]interface{}{
			"prakriti":     map[string]interface{}{"selectedValues": []interface{}{}, "otherValue": "", "notes": ""},
			"sara":         map[string]interface{}{"selectedValues": []interface{}{}, "otherValue": "", "notes": ""},
			"pramana":      map[string]interface{}{"height": "", "weight": "", "additional": "", "notes": ""},
			"ahara_shakti": map[string]interface{}{"abhyarana": "", "jarana": "", "notes": ""},
			"vaya":         map[string]interface{}{"age": "", "classification": "", "notes": ""},
		},
	}
	out, err := SanitizeAyurvedaFields(af)
	if err != nil {
		t.Fatalf("pristine form must be accepted: %v", err)
	}
	vaya := out["dashavidha"].(map[string]interface{})["vaya"].(map[string]interface{})
	if _, exists := vaya["age"]; exists {
		t.Fatalf("empty age must not be stored: %v", vaya)
	}
	pramana := out["dashavidha"].(map[string]interface{})["pramana"].(map[string]interface{})
	if _, exists := pramana["height"]; exists {
		t.Fatalf("empty measurement must not be stored: %v", pramana)
	}
}

func TestSanitizeVayaKeepsValidAge(t *testing.T) {
	out, err := SanitizeAyurvedaFields(models.JSONB{
		"dashavidha": map[string]interface{}{
			"vaya": map[string]interface{}{"age": "42", "classification": "Madhya"},
		},
	})
	if err != nil {
		t.Fatalf("valid age rejected: %v", err)
	}
	vaya := out["dashavidha"].(map[string]interface{})["vaya"].(map[string]interface{})
	if vaya["age"] != "42" {
		t.Fatalf("age lost: %v", vaya)
	}
}

func TestSanitizeVayaRejectsBadAge(t *testing.T) {
	if _, err := SanitizeAyurvedaFields(models.JSONB{
		"dashavidha": map[string]interface{}{"vaya": map[string]interface{}{"age": "abc"}},
	}); err == nil {
		t.Fatal("non-numeric age must be rejected")
	}
}

func TestSanitizeAyurvedaFieldsEmptyAndPartial(t *testing.T) {
	if out, err := SanitizeAyurvedaFields(nil); err != nil || out != nil {
		t.Fatalf("empty examination must be accepted, got %v / %v", out, err)
	}
	out, err := SanitizeAyurvedaFields(models.JSONB{"ashtavidha": map[string]interface{}{"nadi": map[string]interface{}{"notes": "only a note"}}})
	if err != nil {
		t.Fatalf("partial examination: %v", err)
	}
	if _, ok := out["dashavidha"]; ok {
		t.Fatal("missing section must not be invented")
	}
}

func TestMergeAyurvedaFieldsPartialUpdate(t *testing.T) {
	existing := models.JSONB{
		"ashtavidha": map[string]interface{}{"nadi": "saved", "mala": "saved"},
		"prakriti":   "Vata",
	}
	incoming := models.JSONB{"ashtavidha": map[string]interface{}{"nadi": "updated"}}
	merged := MergeAyurvedaFields(existing, incoming)
	asht := merged["ashtavidha"].(map[string]interface{})
	if asht["nadi"] != "updated" || asht["mala"] != "saved" {
		t.Fatalf("partial merge lost fields: %v", asht)
	}
	if merged["prakriti"] != "Vata" {
		t.Fatal("top-level ayurveda keys must be preserved")
	}
	if len(MergeAyurvedaFields(existing, nil)) != len(existing) {
		t.Fatal("nil incoming must not change existing data")
	}
}

func TestRepeatedSanitizeIsIdempotent(t *testing.T) {
	first, err := SanitizeAyurvedaFields(sampleAyurvedaFields())
	if err != nil {
		t.Fatalf("first sanitize: %v", err)
	}
	second, err := SanitizeAyurvedaFields(first)
	if err != nil {
		t.Fatalf("second sanitize: %v", err)
	}
	if len(first["ashtavidha"].(map[string]interface{})) != len(second["ashtavidha"].(map[string]interface{})) {
		t.Fatal("repeated save changed the stored structure")
	}
	nadi1 := first["ashtavidha"].(map[string]interface{})["nadi"].(map[string]interface{})
	nadi2 := second["ashtavidha"].(map[string]interface{})["nadi"].(map[string]interface{})
	if len(nadi1["selectedValues"].([]interface{})) != len(nadi2["selectedValues"].([]interface{})) {
		t.Fatal("repeated save duplicate selections")
	}
}
