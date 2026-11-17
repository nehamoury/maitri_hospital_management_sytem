package config

import "testing"

func TestValidateJWTSecret(t *testing.T) {
	good := "aB3$kQ9!vX2#rT7*mL5@pE8^yH6&uI4nM0(wZ1\x1f)qS9!dF8*gH3(jK6&rT2#yU7*vB4@nQ9!xC5&mZ8(pL2)"
	if err := validateJWTSecret(good); err != nil {
		t.Fatalf("expected good secret to pass, got: %v", err)
	}

	cases := []struct {
		name   string
		secret string
	}{
		{"too short", "abcXYZ123"},
		{"repeated chunk", "ChangeMe123!ChangeMe123!ChangeMe123!XYZ"},
		{"example placeholder", "CHANGE_ME_IN_PRODUCTION_JWT_SECRET_EXACT"},
		{"common marker", "your-secret-key-here-xxxxx"},
		{"all same letters", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if err := validateJWTSecret(tc.secret); err == nil {
				t.Fatalf("expected %q to be rejected", tc.secret)
			}
		})
	}
}
