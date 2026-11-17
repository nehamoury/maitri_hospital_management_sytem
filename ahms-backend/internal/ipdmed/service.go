package ipdmed

import (
	"errors"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

// DocumentUpload carries the stored-file metadata produced by the handler so
// the service can persist the document row without touching the filesystem.
type DocumentUpload struct {
	FileName string
	FilePath string
	FileType string
	FileSize int64
	DocType  string
	Notes    string
}

// Service contains the IPD medication business logic.
type Service interface {
	// Orders.
	CreateOrder(admissionID string, req MedicationOrderRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error)
	ModifyOrder(orderID string, req MedicationOrderRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error)
	VerifyOrder(orderID string, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error)
	DiscontinueOrder(orderID string, req DiscontinueRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error)
	CancelOrder(orderID string, req CancelRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error)
	GetOrder(orderID string, scope *models.DataScope) (*models.IPDMedicationOrder, error)
	ListOrders(admissionID string, scope *models.DataScope) ([]models.IPDMedicationOrder, error)
	GetOrderHistory(orderID string, scope *models.DataScope) (*MedicationHistoryResponse, error)

	// Nurse MAR.
	RecordAdministration(req MARRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationAdministration, error)
	GetMedicationChart(admissionID, date string, scope *models.DataScope) (*MedicationChartResponse, error)
	GetMedicationHistory(admissionID string, scope *models.DataScope) ([]MARAdministrationResponse, error)

	// Handwritten prescription documents.
	UploadDocument(admissionID string, meta DocumentUpload, userID uuid.UUID, scope *models.DataScope) (*models.IPDPrescriptionDocument, error)
	GetDocument(docID string, scope *models.DataScope) (*models.IPDPrescriptionDocument, error)
	TranscribeDocument(docID string, req TranscribeRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDPrescriptionDocument, error)
	VerifyDocument(docID string, userID uuid.UUID, scope *models.DataScope) (*models.IPDPrescriptionDocument, error)
	ClarifyDocument(docID string, req ClarifyRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDPrescriptionDocument, error)
	ListDocuments(admissionID string, scope *models.DataScope) ([]models.IPDPrescriptionDocument, error)
}

type service struct {
	repo Repository
}

// NewService builds a Service.
func NewService(repo Repository) Service {
	return &service{repo: repo}
}

func parseUUID(s string) (uuid.UUID, error) {
	return uuid.Parse(s)
}

func parseDate(s string) (time.Time, error) {
	return time.Parse("2006-01-02", s)
}

// requireActiveAdmission loads the admission and rejects clinical work on a
// discharged/cancelled stay.
func (s *service) requireActiveAdmission(admissionID string, scope *models.DataScope) (*models.Admission, error) {
	id, err := parseUUID(admissionID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	a, err := s.repo.FindAdmissionByID(id, scope)
	if err != nil {
		return nil, err
	}
	if a.Status != models.AdmissionAdmitted && a.Status != models.AdmissionTransferred {
		return nil, ErrInvalidState
	}
	return a, nil
}

// resolveDoctor picks the ordering doctor: the caller's own doctor row when
// present, otherwise the admission's treating doctor (admin/secretary entry).
func (s *service) resolveDoctor(userID uuid.UUID, a *models.Admission) (uuid.UUID, error) {
	d, err := s.repo.FindDoctorByUserID(userID)
	if err == nil && d != nil {
		return d.ID, nil
	}
	if errors.Is(err, ErrNotFound) {
		return a.DoctorID, nil
	}
	return uuid.Nil, err
}

// buildOrder applies a request onto an order, resolving the medicine snapshot.
func (s *service) buildOrder(a *models.Admission, doctorID uuid.UUID, req MedicationOrderRequest, userID uuid.UUID) (*models.IPDMedicationOrder, error) {
	o := &models.IPDMedicationOrder{
		AdmissionID:          a.ID,
		PatientID:            a.PatientID,
		DoctorID:             doctorID,
		MedicineNameSnapshot: req.MedicineName,
		Formulation:          req.Formulation,
		Dosage:               req.Dosage,
		DoseQuantity:         req.DoseQuantity,
		DoseUnit:             req.DoseUnit,
		Route:                req.Route,
		Frequency:            req.Frequency,
		Duration:             req.Duration,
		ScheduledTimes:       models.JSONList(req.ScheduledTimes),
		Quantity:             req.Quantity,
		Instructions:         req.Instructions,
		Anupana:              req.Anupana,
		IsPRN:                req.IsPRN,
		PRNIndication:        req.PRNIndication,
		MaxDailyDose:         req.MaxDailyDose,
		Status:               models.MedOrderPendingVerification,
		Version:              1,
		CreatedByUserID:      userID,
	}
	if req.MedicineID != "" {
		mid, err := parseUUID(req.MedicineID)
		if err != nil {
			return nil, ErrInvalidInput
		}
		m, err := s.repo.FindMedicineByID(mid)
		if err != nil {
			return nil, err
		}
		o.MedicineID = &mid
		o.MedicineNameSnapshot = m.Name
		if o.Formulation == "" {
			o.Formulation = m.Formulation
		}
	}
	if req.StartDate != "" {
		d, err := parseDate(req.StartDate)
		if err != nil {
			return nil, ErrInvalidInput
		}
		o.StartDate = &d
	}
	if req.EndDate != "" {
		d, err := parseDate(req.EndDate)
		if err != nil {
			return nil, ErrInvalidInput
		}
		o.EndDate = &d
	}
	if req.SourceDocumentID != "" {
		sid, err := parseUUID(req.SourceDocumentID)
		if err != nil {
			return nil, ErrInvalidInput
		}
		o.SourceDocumentID = &sid
	}
	if !o.IsPRN && len(o.ScheduledTimes) == 0 {
		return nil, ErrInvalidInput
	}
	if o.DoseQuantity <= 0 {
		o.DoseQuantity = 1
	}
	return o, nil
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

func (s *service) CreateOrder(admissionID string, req MedicationOrderRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error) {
	a, err := s.requireActiveAdmission(admissionID, scope)
	if err != nil {
		return nil, err
	}
	doctorID, err := s.resolveDoctor(userID, a)
	if err != nil {
		return nil, err
	}
	o, err := s.buildOrder(a, doctorID, req, userID)
	if err != nil {
		return nil, err
	}
	if err := s.repo.CreateOrder(o); err != nil {
		return nil, err
	}
	return s.repo.FindOrderByID(o.ID)
}

func (s *service) ModifyOrder(orderID string, req MedicationOrderRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error) {
	id, err := parseUUID(orderID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	o, err := s.repo.FindOrderByID(id)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil && o.DoctorID != *scope.DoctorID {
		return nil, ErrNotFound
	}
	if o.Status != models.MedOrderPendingVerification && o.Status != models.MedOrderActive {
		return nil, ErrInvalidState
	}

	// An active order is never overwritten: snapshot the current instruction
	// as a new immutable version before applying the change.
	if o.Status == models.MedOrderActive {
		snapshot := orderSnapshot(o)
		v := &models.IPDMedicationOrderVersion{
			OrderID:         o.ID,
			Version:         o.Version,
			Snapshot:        snapshot,
			ChangeReason:    "order modified",
			ChangedByUserID: userID,
		}
		if err := s.repo.CreateOrderVersion(v); err != nil {
			return nil, err
		}
		o.Version++
	}

	a, err := s.repo.FindAdmissionByID(o.AdmissionID, nil)
	if err != nil {
		return nil, err
	}
	updated, err := s.buildOrder(a, o.DoctorID, req, o.CreatedByUserID)
	if err != nil {
		return nil, err
	}
	// Preserve identity and lifecycle fields; only the clinical instruction changes.
	updated.ID = o.ID
	updated.CreatedAt = o.CreatedAt
	updated.CreatedByUserID = o.CreatedByUserID
	updated.Status = o.Status
	updated.Version = o.Version
	updated.IssuedQty = o.IssuedQty
	updated.AdministeredQty = o.AdministeredQty
	updated.VerifiedByUserID = o.VerifiedByUserID
	updated.VerifiedAt = o.VerifiedAt
	updated.DiscontinuedByUserID = o.DiscontinuedByUserID
	updated.DiscontinuedAt = o.DiscontinuedAt
	updated.DiscontinueReason = o.DiscontinueReason
	updated.CancelledByUserID = o.CancelledByUserID
	updated.CancelReason = o.CancelReason
	if err := s.repo.UpdateOrder(updated); err != nil {
		return nil, err
	}
	return s.repo.FindOrderByID(o.ID)
}

func (s *service) VerifyOrder(orderID string, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error) {
	id, err := parseUUID(orderID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	o, err := s.repo.FindOrderByID(id)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil && o.DoctorID != *scope.DoctorID {
		return nil, ErrNotFound
	}
	if o.Status != models.MedOrderPendingVerification && o.Status != models.MedOrderDraft {
		return nil, ErrInvalidState
	}
	now := time.Now()
	o.Status = models.MedOrderActive
	o.VerifiedByUserID = &userID
	o.VerifiedAt = &now
	if err := s.repo.UpdateOrder(o); err != nil {
		return nil, err
	}
	return s.repo.FindOrderByID(o.ID)
}

func (s *service) DiscontinueOrder(orderID string, req DiscontinueRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error) {
	id, err := parseUUID(orderID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	o, err := s.repo.FindOrderByID(id)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil && o.DoctorID != *scope.DoctorID {
		return nil, ErrNotFound
	}
	switch o.Status {
	case models.MedOrderActive, models.MedOrderPartiallyIssued, models.MedOrderOnHold:
	default:
		return nil, ErrInvalidState
	}
	now := time.Now()
	o.Status = models.MedOrderDiscontinued
	o.DiscontinuedByUserID = &userID
	o.DiscontinuedAt = &now
	o.DiscontinueReason = req.Reason
	if err := s.repo.UpdateOrder(o); err != nil {
		return nil, err
	}
	return s.repo.FindOrderByID(o.ID)
}

func (s *service) CancelOrder(orderID string, req CancelRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationOrder, error) {
	id, err := parseUUID(orderID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	o, err := s.repo.FindOrderByID(id)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil && o.DoctorID != *scope.DoctorID {
		return nil, ErrNotFound
	}
	switch o.Status {
	case models.MedOrderDraft, models.MedOrderPendingVerification:
	default:
		return nil, ErrInvalidState
	}
	o.Status = models.MedOrderCancelled
	o.CancelledByUserID = &userID
	o.CancelReason = req.Reason
	if err := s.repo.UpdateOrder(o); err != nil {
		return nil, err
	}
	return s.repo.FindOrderByID(o.ID)
}

func (s *service) GetOrder(orderID string, scope *models.DataScope) (*models.IPDMedicationOrder, error) {
	id, err := parseUUID(orderID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	o, err := s.repo.FindOrderByID(id)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil && o.DoctorID != *scope.DoctorID {
		return nil, ErrNotFound
	}
	return o, nil
}

func (s *service) ListOrders(admissionID string, scope *models.DataScope) ([]models.IPDMedicationOrder, error) {
	id, err := parseUUID(admissionID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	return s.repo.ListOrdersByAdmission(id, scope)
}

func (s *service) GetOrderHistory(orderID string, scope *models.DataScope) (*MedicationHistoryResponse, error) {
	o, err := s.GetOrder(orderID, scope)
	if err != nil {
		return nil, err
	}
	versions, err := s.repo.ListOrderVersions(o.ID)
	if err != nil {
		return nil, err
	}
	admins, err := s.repo.ListAdministrationsByOrder(o.ID)
	if err != nil {
		return nil, err
	}
	resp := &MedicationHistoryResponse{
		Order:           toOrderResponse(o),
		Versions:        make([]OrderVersionResponse, 0, len(versions)),
		Administrations: make([]MARAdministrationResponse, 0, len(admins)),
	}
	for i := range versions {
		resp.Versions = append(resp.Versions, toVersionResponse(&versions[i]))
	}
	for i := range admins {
		resp.Administrations = append(resp.Administrations, toMARResponse(&admins[i]))
	}
	return resp, nil
}

// ---------------------------------------------------------------------------
// Nurse MAR
// ---------------------------------------------------------------------------

func (s *service) RecordAdministration(req MARRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDMedicationAdministration, error) {
	orderID, err := parseUUID(req.OrderID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	o, err := s.repo.FindOrderByID(orderID)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil && o.DoctorID != *scope.DoctorID {
		return nil, ErrNotFound
	}
	// Only verified, active/issued orders may be administered.
	if o.Status != models.MedOrderActive && o.Status != models.MedOrderPartiallyIssued && o.Status != models.MedOrderIssued {
		return nil, ErrInvalidState
	}
	// Administration requires that pharmacy has actually issued stock.
	if o.IssuedQty <= 0 {
		return nil, ErrInvalidState
	}
	// A GIVEN dose consumes ConsumedQty units of the issued quantity; never
	// exceed the issued amount. ConsumedQty defaults to the order's
	// DoseQuantity (or 1 when unset).
	consumed := req.ConsumedQty
	if consumed <= 0 {
		consumed = o.DoseQuantity
		if consumed <= 0 {
			consumed = 1
		}
	}
	if req.Status == models.MARGiven {
		admins, err := s.repo.ListAdministrationsByOrder(o.ID)
		if err != nil {
			return nil, err
		}
		var administered float64
		for i := range admins {
			if admins[i].Status == models.MARGiven {
				cq := admins[i].ConsumedQty
				if cq <= 0 {
					cq = o.DoseQuantity
					if cq <= 0 {
						cq = 1
					}
				}
				administered += cq
			}
		}
		if administered+consumed > o.IssuedQty {
			return nil, ErrAdministrationExceedsIssued
		}
	}
	// The admission must still be an active stay.
	if _, err := s.requireActiveAdmission(o.AdmissionID.String(), nil); err != nil {
		return nil, err
	}
	if !models.ValidMARStatuses[req.Status] {
		return nil, ErrInvalidInput
	}
	if req.Status != models.MARGiven && req.Reason == "" {
		return nil, ErrInvalidInput
	}
	if o.IsPRN {
		if req.ScheduledSlot != "PRN" {
			return nil, ErrInvalidInput
		}
	} else if !containsString(o.ScheduledTimes, req.ScheduledSlot) {
		return nil, ErrInvalidInput
	}
	date, err := parseDate(req.ScheduledDate)
	if err != nil {
		return nil, ErrInvalidInput
	}

	// Idempotent replay: the same key returns the original record.
	if req.IdempotencyKey != "" {
		if existing, err := s.repo.FindAdministrationByOrderSlot(orderID, date, req.ScheduledSlot); err == nil && existing.IdempotencyKey == req.IdempotencyKey {
			return existing, nil
		}
	}

	if _, err := s.repo.FindAdministrationByOrderSlot(orderID, date, req.ScheduledSlot); err == nil {
		return nil, ErrDuplicateDose
	} else if !errors.Is(err, ErrNotFound) {
		return nil, err
	}

	a := &models.IPDMedicationAdministration{
		OrderID:        o.ID,
		AdmissionID:    o.AdmissionID,
		PatientID:      o.PatientID,
		ScheduledDate:  date,
		ScheduledSlot:  req.ScheduledSlot,
		Status:         req.Status,
		Reason:         req.Reason,
		Remarks:        req.Remarks,
		NotifiedDoctor: req.NotifiedDoctor,
		NurseUserID:    userID,
		IdempotencyKey: req.IdempotencyKey,
		ConsumedQty:    consumed,
	}
	if req.Status == models.MARGiven {
		a.AdministeredDose = req.AdministeredDose
		if a.AdministeredDose == "" {
			a.AdministeredDose = o.Dosage
		}
		a.Route = req.Route
		if a.Route == "" {
			a.Route = o.Route
		}
		if req.AdministeredAt != "" {
			ts, err := time.Parse(time.RFC3339, req.AdministeredAt)
			if err != nil {
				return nil, ErrInvalidInput
			}
			a.AdministeredAt = &ts
		} else {
			now := time.Now()
			a.AdministeredAt = &now
		}
	}
	if err := s.repo.CreateAdministration(a); err != nil {
		return nil, err
	}
	if req.Status == models.MARGiven {
		newAdministered := o.AdministeredQty + consumed
		o.AdministeredQty = newAdministered
		_ = s.repo.UpdateOrder(o)
	}
	return s.repo.FindAdministrationByOrderSlot(o.ID, date, req.ScheduledSlot)
}

// GetMedicationChart computes the nurse's chart for one admission on one date:
// every verified active order with its scheduled slots, annotated with any
// administration already recorded.
func (s *service) GetMedicationChart(admissionID, date string, scope *models.DataScope) (*MedicationChartResponse, error) {
	a, err := s.requireActiveAdmission(admissionID, scope)
	if err != nil {
		return nil, err
	}
	chartDate, err := parseDate(date)
	if err != nil {
		return nil, ErrInvalidInput
	}
	orders, err := s.repo.ListOrdersByAdmission(a.ID, scope)
	if err != nil {
		return nil, err
	}
	admins, err := s.repo.ListAdministrationsByAdmission(a.ID)
	if err != nil {
		return nil, err
	}
	adminBySlot := make(map[string]*models.IPDMedicationAdministration, len(admins))
	for i := range admins {
		ad := &admins[i]
		if ad.ScheduledDate.Format("2006-01-02") != date {
			continue
		}
		key := ad.OrderID.String() + "|" + ad.ScheduledSlot
		adminBySlot[key] = ad
	}

	resp := &MedicationChartResponse{
		AdmissionID: a.ID.String(),
		AdmissionNo: a.AdmissionNo,
		PatientName: a.Patient.FullName,
		UHID:        a.Patient.UHID,
		ChartDate:   date,
		Rows:        make([]MAROrderRow, 0, len(orders)),
	}
	if a.Bed != nil {
		resp.WardName = a.Bed.Ward.Name
		resp.BedNo = a.Bed.BedNo
	}

	for i := range orders {
		o := &orders[i]
		if o.Status != models.MedOrderActive && o.Status != models.MedOrderPartiallyIssued && o.Status != models.MedOrderIssued {
			continue
		}
		if o.IssuedQty <= 0 {
			continue
		}
		if !orderCoversDate(o, chartDate) {
			continue
		}
		row := MAROrderRow{
			OrderID:       o.ID.String(),
			MedicineName:  o.MedicineNameSnapshot,
			Formulation:   o.Formulation,
			Dosage:        o.Dosage,
			Route:         o.Route,
			Frequency:     o.Frequency,
			Anupana:       o.Anupana,
			Instructions:  o.Instructions,
			IsPRN:         o.IsPRN,
			PRNIndication: o.PRNIndication,
			Status:        o.Status,
			Version:       o.Version,
			Quantity:      o.Quantity,
			IssuedQty:     o.IssuedQty,
			RemainingQty:  o.Quantity - o.IssuedQty,
			DoctorName:    o.Doctor.User.FullName,
			Slots:         make([]MARSlot, 0),
		}
		if o.VerifiedAt != nil {
			row.VerifiedAt = o.VerifiedAt.Format(time.RFC3339)
		}
		slots := []string{"PRN"}
		if !o.IsPRN {
			slots = append([]string(nil), o.ScheduledTimes...)
		}
		for _, slot := range slots {
			ms := MARSlot{ScheduledDate: date, ScheduledSlot: slot, Status: "PENDING"}
			if ad, ok := adminBySlot[o.ID.String()+"|"+slot]; ok {
				ms.Status = ad.Status
				ms.AdministrationID = ad.ID.String()
				ms.Reason = ad.Reason
				if ad.AdministeredAt != nil {
					ms.AdministeredAt = ad.AdministeredAt.Format(time.RFC3339)
				}
				if ad.Nurse.ID != uuid.Nil {
					ms.NurseName = ad.Nurse.FullName
				}
			}
			row.Slots = append(row.Slots, ms)
		}
		resp.Rows = append(resp.Rows, row)
	}
	return resp, nil
}

func (s *service) GetMedicationHistory(admissionID string, scope *models.DataScope) ([]MARAdministrationResponse, error) {
	id, err := parseUUID(admissionID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	admins, err := s.repo.ListAdministrationsByAdmission(id)
	if err != nil {
		return nil, err
	}
	out := make([]MARAdministrationResponse, 0, len(admins))
	for i := range admins {
		out = append(out, toMARResponse(&admins[i]))
	}
	return out, nil
}

// ---------------------------------------------------------------------------
// Handwritten prescription documents
// ---------------------------------------------------------------------------

func (s *service) UploadDocument(admissionID string, meta DocumentUpload, userID uuid.UUID, scope *models.DataScope) (*models.IPDPrescriptionDocument, error) {
	a, err := s.requireActiveAdmission(admissionID, scope)
	if err != nil {
		return nil, err
	}
	docType := meta.DocType
	if docType == "" {
		docType = "HANDWRITTEN_PRESCRIPTION"
	}
	d := &models.IPDPrescriptionDocument{
		PatientID:          a.PatientID,
		AdmissionID:        a.ID,
		DocType:            docType,
		Notes:              meta.Notes,
		FileName:           meta.FileName,
		FilePath:           meta.FilePath,
		FileType:           meta.FileType,
		FileSize:           meta.FileSize,
		UploadedByUserID:   userID,
		VerificationStatus: models.RxDocPending,
	}
	if err := s.repo.CreateDocument(d); err != nil {
		return nil, err
	}
	return s.repo.FindDocumentByID(d.ID)
}

func (s *service) GetDocument(docID string, scope *models.DataScope) (*models.IPDPrescriptionDocument, error) {
	id, err := parseUUID(docID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	d, err := s.repo.FindDocumentByID(id)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil {
		if _, err := s.repo.FindAdmissionByID(d.AdmissionID, scope); err != nil {
			return nil, err
		}
	}
	return d, nil
}

func (s *service) TranscribeDocument(docID string, req TranscribeRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDPrescriptionDocument, error) {
	id, err := parseUUID(docID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	d, err := s.repo.FindDocumentByID(id)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil {
		if _, err := s.repo.FindAdmissionByID(d.AdmissionID, scope); err != nil {
			return nil, err
		}
	}
	now := time.Now()
	d.TranscribedByUserID = &userID
	d.TranscribedAt = &now
	d.TranscriptionNotes = req.Notes
	if err := s.repo.UpdateDocument(d); err != nil {
		return nil, err
	}
	return s.repo.FindDocumentByID(d.ID)
}

func (s *service) VerifyDocument(docID string, userID uuid.UUID, scope *models.DataScope) (*models.IPDPrescriptionDocument, error) {
	id, err := parseUUID(docID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	d, err := s.repo.FindDocumentByID(id)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil {
		if _, err := s.repo.FindAdmissionByID(d.AdmissionID, scope); err != nil {
			return nil, err
		}
	}
	if d.VerificationStatus != models.RxDocPending {
		return nil, ErrInvalidState
	}
	now := time.Now()
	d.VerificationStatus = models.RxDocVerified
	d.VerifiedByUserID = &userID
	d.VerifiedAt = &now
	d.ClarificationRequired = false
	if err := s.repo.UpdateDocument(d); err != nil {
		return nil, err
	}
	return s.repo.FindDocumentByID(d.ID)
}

func (s *service) ClarifyDocument(docID string, req ClarifyRequest, userID uuid.UUID, scope *models.DataScope) (*models.IPDPrescriptionDocument, error) {
	id, err := parseUUID(docID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	d, err := s.repo.FindDocumentByID(id)
	if err != nil {
		return nil, err
	}
	if scope != nil && scope.DoctorID != nil {
		if _, err := s.repo.FindAdmissionByID(d.AdmissionID, scope); err != nil {
			return nil, err
		}
	}
	d.VerificationStatus = models.RxDocRejected
	d.ClarificationRequired = true
	d.ClarificationNotes = req.Notes
	if err := s.repo.UpdateDocument(d); err != nil {
		return nil, err
	}
	return s.repo.FindDocumentByID(d.ID)
}

func (s *service) ListDocuments(admissionID string, scope *models.DataScope) ([]models.IPDPrescriptionDocument, error) {
	id, err := parseUUID(admissionID)
	if err != nil {
		return nil, ErrInvalidInput
	}
	return s.repo.ListDocumentsByAdmission(id, scope)
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func containsString(list []string, v string) bool {
	for _, s := range list {
		if s == v {
			return true
		}
	}
	return false
}

// orderCoversDate reports whether a date falls inside the order's active
// window. Missing bounds are treated as open-ended.
func orderCoversDate(o *models.IPDMedicationOrder, date time.Time) bool {
	if o.StartDate != nil && date.Before(*o.StartDate) {
		return false
	}
	if o.EndDate != nil && date.After(*o.EndDate) {
		return false
	}
	return true
}

// orderSnapshot captures the clinical instruction for the version history.
func orderSnapshot(o *models.IPDMedicationOrder) models.JSONB {
	return models.JSONB{
		"medicine_id":     uuidString(orNil(o.MedicineID)),
		"medicine_name":   o.MedicineNameSnapshot,
		"formulation":     o.Formulation,
		"dosage":          o.Dosage,
		"route":           o.Route,
		"frequency":       o.Frequency,
		"duration":        o.Duration,
		"start_date":      fmtDatePtr(o.StartDate),
		"end_date":        fmtDatePtr(o.EndDate),
		"scheduled_times": []string(o.ScheduledTimes),
		"quantity":        o.Quantity,
		"instructions":    o.Instructions,
		"anupana":         o.Anupana,
		"is_prn":          o.IsPRN,
		"prn_indication":  o.PRNIndication,
		"max_daily_dose":  o.MaxDailyDose,
		"status":          o.Status,
		"version":         o.Version,
	}
}

func orNil(id *uuid.UUID) uuid.UUID {
	if id == nil {
		return uuid.Nil
	}
	return *id
}
