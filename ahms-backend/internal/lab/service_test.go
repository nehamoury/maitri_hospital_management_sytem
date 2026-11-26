package lab

import (
	"errors"
	"testing"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

func TestNormalizeTurnaround(t *testing.T) {
	tests := []struct {
		name        string
		minutes     int
		hours       int
		wantMinutes int
		wantHours   int
		wantProv    bool
		wantErr     error
	}{
		{"30 minutes", 30, 0, 30, 1, true, nil},
		{"1 hour via minutes", 60, 0, 60, 1, true, nil},
		{"6 hours via minutes", 360, 0, 360, 6, true, nil},
		{"24 hours via minutes", 1440, 0, 1440, 24, true, nil},
		{"3 days via minutes", 4320, 0, 4320, 72, true, nil},
		{"legacy 6 hours", 0, 6, 360, 6, true, nil},
		{"zero fallback", 0, 0, 0, 0, false, nil},
		{"negative minutes", -10, 0, 0, 0, false, ErrInvalidTurnaround},
		{"negative hours", 0, -2, 0, 0, false, ErrInvalidTurnaround},
		{"exceeds max minutes", maxTurnaroundMinutes + 1, 0, 0, 0, false, ErrInvalidTurnaround},
		{"exceeds max hours", 0, (maxTurnaroundMinutes / 60) + 1, 0, 0, false, ErrInvalidTurnaround},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			m, h, prov, err := normalizeTurnaround(tc.minutes, tc.hours)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("got err %v, want %v", err, tc.wantErr)
			}
			if m != tc.wantMinutes || h != tc.wantHours || prov != tc.wantProv {
				t.Fatalf("got (%d, %d, %v), want (%d, %d, %v)", m, h, prov, tc.wantMinutes, tc.wantHours, tc.wantProv)
			}
		})
	}
}

func TestTestToResponseLegacyBackfill(t *testing.T) {
	s := &service{}
	legacy := models.InvestigationTest{
		BaseModel:       models.BaseModel{ID: uuid.New()},
		Name:            "CBC",
		Code:            "CBC",
		TurnaroundHours: 24,
	}
	resp := s.testToResponse(legacy)
	if resp.TurnaroundMinutes != 1440 || resp.TurnaroundHours != 24 {
		t.Fatalf("legacy backfill failed: got (%d min, %d hr)", resp.TurnaroundMinutes, resp.TurnaroundHours)
	}

	modern := models.InvestigationTest{
		BaseModel:         models.BaseModel{ID: uuid.New()},
		Name:              "Urine Routine",
		Code:              "URINE",
		TurnaroundHours:   1,
		TurnaroundMinutes: 30,
	}
	resp2 := s.testToResponse(modern)
	if resp2.TurnaroundMinutes != 30 || resp2.TurnaroundHours != 1 {
		t.Fatalf("modern response failed: got (%d min, %d hr)", resp2.TurnaroundMinutes, resp2.TurnaroundHours)
	}
}
