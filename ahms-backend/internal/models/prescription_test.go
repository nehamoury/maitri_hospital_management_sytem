package models

import "testing"

// TestPrescriptionTransitionMatrix pins the full lifecycle state machine. Any
// change here must be a deliberate clinical decision, because these rules gate
// verification, cancellation and dispensing.
func TestPrescriptionTransitionMatrix(t *testing.T) {
	statuses := PrescriptionStatuses()

	allowed := map[string]map[string]bool{
		PrescriptionPrescribed: {
			PrescriptionVerified:  true,
			PrescriptionCancelled: true,
			// Dispensing transitions are driven by the pharmacy workflow
			// (quantity + stock side effects), never by a manual status call.
		},
		PrescriptionVerified: {
			PrescriptionCancelled:          true,
			PrescriptionPartiallyDispensed: true,
			PrescriptionDispensed:          true,
		},
		PrescriptionPartiallyDispensed: {
			PrescriptionCancelled:          true,
			PrescriptionPartiallyDispensed: true,
			PrescriptionDispensed:          true,
		},
		PrescriptionDispensed: {},
		PrescriptionCancelled: {},
	}

	for _, from := range statuses {
		for _, to := range statuses {
			want := allowed[from][to]
			if got := CanTransitionPrescription(from, to); got != want {
				t.Errorf("CanTransitionPrescription(%s, %s) = %v, want %v", from, to, got, want)
			}
		}
	}
}

func TestPrescriptionCancelledIsTerminal(t *testing.T) {
	for _, to := range PrescriptionStatuses() {
		if CanTransitionPrescription(PrescriptionCancelled, to) {
			t.Fatalf("CANCELLED must be terminal, but transition to %s was allowed", to)
		}
	}
}

func TestPrescriptionDispensedCannotBeCancelled(t *testing.T) {
	if CanTransitionPrescription(PrescriptionDispensed, PrescriptionCancelled) {
		t.Fatal("a fully dispensed prescription must not be cancellable")
	}
}

func TestPrescriptionIsDispensable(t *testing.T) {
	cases := map[string]bool{
		PrescriptionPrescribed:         false,
		PrescriptionVerified:           true,
		PrescriptionPartiallyDispensed: true,
		PrescriptionDispensed:          false,
		PrescriptionCancelled:          false,
	}
	for status, want := range cases {
		if got := PrescriptionIsDispensable(status); got != want {
			t.Errorf("PrescriptionIsDispensable(%s) = %v, want %v", status, got, want)
		}
	}
}

func TestIsValidPrescriptionStatus(t *testing.T) {
	for _, s := range PrescriptionStatuses() {
		if !IsValidPrescriptionStatus(s) {
			t.Errorf("%s should be a valid status", s)
		}
	}
	for _, s := range []string{"", "PENDING", "prescribed", "verified"} {
		if IsValidPrescriptionStatus(s) {
			t.Errorf("%q should not be a valid status", s)
		}
	}
}
