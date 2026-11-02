package pharmacy

import (
	"sort"
	"time"

	"github.com/google/uuid"
)

// fefoCandidate is one eligible batch offered to the allocator. The caller must
// already have filtered out expired, blocked and depleted batches.
type fefoCandidate struct {
	BatchID     uuid.UUID
	BatchNumber string
	Expiry      *time.Time
	Remaining   float64
}

// fefoAllocation is a (batch, qty) pair taken from a single batch.
type fefoAllocation struct {
	BatchID     uuid.UUID
	BatchNumber string
	Qty         float64
}

const fefoEpsilon = 1e-9

// allocateFEFO splits `need` base units across the given batches using
// First-Expiry-First-Out: the soonest-expiring batch is consumed first, batches
// with no expiry are taken last, ties break by batch number for determinism.
// It returns the split and ok=true only when the eligible batches together can
// cover `need`; otherwise ok=false and no allocation is produced (so the caller
// never half-deducts).
func allocateFEFO(candidates []fefoCandidate, need float64) ([]fefoAllocation, bool) {
	if need <= fefoEpsilon {
		return nil, true
	}

	ordered := make([]fefoCandidate, len(candidates))
	copy(ordered, candidates)
	sort.SliceStable(ordered, func(i, j int) bool {
		a, b := ordered[i], ordered[j]
		if (a.Expiry == nil) != (b.Expiry == nil) {
			return a.Expiry != nil // dated batches before undated
		}
		if a.Expiry != nil && b.Expiry != nil && !a.Expiry.Equal(*b.Expiry) {
			return a.Expiry.Before(*b.Expiry)
		}
		return a.BatchNumber < b.BatchNumber
	})

	var total float64
	for _, c := range ordered {
		total += c.Remaining
	}
	if total+fefoEpsilon < need {
		return nil, false
	}

	left := need
	allocs := make([]fefoAllocation, 0, len(ordered))
	for _, c := range ordered {
		if left <= fefoEpsilon {
			break
		}
		if c.Remaining <= fefoEpsilon {
			continue
		}
		take := c.Remaining
		if left < take {
			take = left
		}
		allocs = append(allocs, fefoAllocation{BatchID: c.BatchID, BatchNumber: c.BatchNumber, Qty: take})
		left -= take
	}
	return allocs, true
}
