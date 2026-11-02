package pharmacy

import (
	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// ReturnDispensing reverses a completed dispensing — restocking the original
// batches, restoring the prescription quantities and refunding the pharmacy
// bill. It is idempotent: returning an already-reversed dispensing returns the
// existing record with duplicate=true.
func (s *service) ReturnDispensing(dispensingID uuid.UUID, req ReturnDispensingRequest, userID uuid.UUID) (*models.Dispensing, bool, error) {
	return s.repo.ReturnDispensing(dispensingID, req.Reason, userID)
}
