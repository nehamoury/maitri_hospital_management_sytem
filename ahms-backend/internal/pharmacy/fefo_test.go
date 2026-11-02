package pharmacy

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func tms(days int) *time.Time {
	t := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC).AddDate(0, 0, days)
	return &t
}

func TestAllocateFEFOConsumesSoonestExpiryFirst(t *testing.T) {
	near, far := uuid.New(), uuid.New()
	cands := []fefoCandidate{
		{BatchID: far, BatchNumber: "B-FAR", Expiry: tms(300), Remaining: 50},
		{BatchID: near, BatchNumber: "B-NEAR", Expiry: tms(30), Remaining: 10},
	}
	allocs, ok := allocateFEFO(cands, 8)
	if !ok {
		t.Fatal("expected allocation to succeed")
	}
	if len(allocs) != 1 || allocs[0].BatchID != near {
		t.Fatalf("expected 8 taken from soonest batch, got %+v", allocs)
	}
	if allocs[0].Qty != 8 {
		t.Fatalf("expected qty 8, got %v", allocs[0].Qty)
	}
}

func TestAllocateFEFOSplitsAcrossBatches(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	cands := []fefoCandidate{
		{BatchID: b, BatchNumber: "B2", Expiry: tms(200), Remaining: 40},
		{BatchID: a, BatchNumber: "B1", Expiry: tms(100), Remaining: 25},
	}
	allocs, ok := allocateFEFO(cands, 30)
	if !ok {
		t.Fatal("expected allocation to succeed")
	}
	if len(allocs) != 2 {
		t.Fatalf("expected split across 2 batches, got %d", len(allocs))
	}
	// soonest first: all of B1 (25) then 5 from B2.
	if allocs[0].BatchID != a || allocs[0].Qty != 25 {
		t.Fatalf("expected 25 from soonest batch, got %+v", allocs[0])
	}
	if allocs[1].BatchID != b || allocs[1].Qty != 5 {
		t.Fatalf("expected 5 from next batch, got %+v", allocs[1])
	}
}

func TestAllocateFEFOUndatedBatchTakenLast(t *testing.T) {
	dated, undated := uuid.New(), uuid.New()
	cands := []fefoCandidate{
		{BatchID: undated, BatchNumber: "B-NONE", Expiry: nil, Remaining: 100},
		{BatchID: dated, BatchNumber: "B-DATED", Expiry: tms(500), Remaining: 5},
	}
	allocs, ok := allocateFEFO(cands, 8)
	if !ok {
		t.Fatal("expected allocation to succeed")
	}
	if allocs[0].BatchID != dated || allocs[0].Qty != 5 {
		t.Fatalf("expected dated batch consumed before undated, got %+v", allocs[0])
	}
	if allocs[1].BatchID != undated || allocs[1].Qty != 3 {
		t.Fatalf("expected remainder from undated batch, got %+v", allocs[1])
	}
}

func TestAllocateFEFOInsufficientStock(t *testing.T) {
	cands := []fefoCandidate{
		{BatchID: uuid.New(), BatchNumber: "B1", Expiry: tms(100), Remaining: 4},
		{BatchID: uuid.New(), BatchNumber: "B2", Expiry: tms(200), Remaining: 3},
	}
	allocs, ok := allocateFEFO(cands, 10)
	if ok {
		t.Fatal("expected insufficient stock")
	}
	if allocs != nil {
		t.Fatalf("no allocation should be produced on failure, got %+v", allocs)
	}
}

func TestAllocateFEFOTiesBreakByBatchNumber(t *testing.T) {
	y, x := uuid.New(), uuid.New()
	exp := tms(100)
	cands := []fefoCandidate{
		{BatchID: y, BatchNumber: "B-2026-020", Expiry: exp, Remaining: 5},
		{BatchID: x, BatchNumber: "B-2026-010", Expiry: exp, Remaining: 5},
	}
	allocs, ok := allocateFEFO(cands, 5)
	if !ok {
		t.Fatal("expected allocation to succeed")
	}
	if allocs[0].BatchID != x {
		t.Fatalf("expected lower batch number first on equal expiry, got %+v", allocs[0])
	}
}
