package pharmacy

import (
	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// ReturnPurchaseLine sends a quantity of a finalized purchase line back to the
// supplier: it reduces batch and cached stock, books a PURCHASE_RETURN ledger
// entry and credits the invoice (outstanding / payment status recomputed).
func (s *service) ReturnPurchaseLine(invoiceID uuid.UUID, req PurchaseReturnRequest, userID uuid.UUID) (*models.PurchaseInvoice, error) {
	return s.repo.ReturnPurchaseLine(invoiceID, req, userID)
}
