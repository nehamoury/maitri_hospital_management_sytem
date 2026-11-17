package pharmacy

import (
	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// ListIPDOrders returns the verified medication orders available to the
// pharmacy, optionally filtered by status, admission and search text.
func (s *service) ListIPDOrders(status, admissionID, search string) ([]IPDOrderView, error) {
	return s.repo.ListIPDOrders(status, admissionID, search)
}

// IssueIPDOrder finalizes a medicine issue against a verified IPD order. The
// repository performs the stock deduction, ledger writes and IPD bill
// generation atomically; a replayed idempotency key returns the original issue.
func (s *service) IssueIPDOrder(req IPDIssueRequest, userID uuid.UUID) (*models.IPDMedicationIssue, bool, error) {
	orderID, err := uuid.Parse(req.OrderID)
	if err != nil {
		return nil, false, ErrInvalidInput
	}
	var batchID *uuid.UUID
	if req.BatchID != "" {
		bid, err := uuid.Parse(req.BatchID)
		if err != nil {
			return nil, false, ErrInvalidInput
		}
		batchID = &bid
	}
	return s.repo.CreateIPDIssue(orderID, req.Quantity, batchID, req.IdempotencyKey, req.Notes, userID)
}

// ListIPDIssues returns the pharmacy issue history, optionally filtered.
func (s *service) ListIPDIssues(f IPDIssueFilter) ([]models.IPDMedicationIssue, error) {
	return s.repo.ListIPDIssues(f)
}

// ReturnIPDIssue processes an eligible medicine return: restock, return record
// and the billing credit adjustment.
func (s *service) ReturnIPDIssue(issueID string, req IPDReturnRequest, userID uuid.UUID) (*models.IPDMedicationReturn, bool, error) {
	id, err := uuid.Parse(issueID)
	if err != nil {
		return nil, false, ErrInvalidInput
	}
	itemID, err := uuid.Parse(req.ItemID)
	if err != nil {
		return nil, false, ErrInvalidInput
	}
	return s.repo.ReturnIPDIssue(id, itemID, req.Quantity, req.Reason, req.Restockable, req.IdempotencyKey, userID)
}
