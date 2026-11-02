package pharmacy

import (
	"errors"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// AdjustBatch records a signed, batch-level stock correction (write-off,
// damage, expiry disposal or an approved recount). Manual adjustment is the
// only way stock changes outside purchase/dispense, so a reason is required to
// keep the ledger auditable. The Kind is normalised to a ledger transaction
// type; an expiry disposal is booked as a write-off.
func (s *service) AdjustBatch(batchID uuid.UUID, req BatchAdjustRequest, userID uuid.UUID) (*models.MedicineBatch, error) {
	if req.Quantity == 0 {
		return nil, errors.New("adjustment quantity must not be zero")
	}
	batch, err := s.repo.AdjustBatch(batchID, req.Quantity, req.Reason, normalizeAdjustKind(req.Kind), userID)
	if err != nil {
		return nil, err
	}
	return batch, nil
}

func normalizeAdjustKind(kind string) string {
	switch kind {
	case models.InventoryAdjustment:
		return models.InventoryAdjustment
	case models.InventoryWriteOff, "EXPIRED":
		return models.InventoryWriteOff
	default:
		return models.InventoryAdjustment
	}
}
