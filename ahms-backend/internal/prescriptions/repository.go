package prescriptions

import (
	"errors"
	"fmt"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ListInput carries optional filters for listing prescriptions for the
// pharmacy dispensing queue: a free-text search (patient name or UHID) and
// an optional status filter.
type ListInput struct {
	Search    string
	Status    string
	PatientID string
}

var (
	// ErrNotFound is returned when a prescription/encounter id doesn't match.
	ErrNotFound = errors.New("prescription not found")
	// ErrInvalidTransition is returned for any status change that the
	// prescription state machine does not allow.
	ErrInvalidTransition = errors.New("invalid prescription status transition")
	// ErrFullyDispensed blocks cancellation once every line is fully issued.
	ErrFullyDispensed = errors.New("fully dispensed prescription cannot be cancelled")
	// ErrCancellationReasonRequired guards the mandatory reason field.
	ErrCancellationReasonRequired = errors.New("cancellation reason is required")
)

// Repository is the data-access layer for prescriptions.
type Repository interface {
	FindByEncounterID(encounterID uuid.UUID, scope *models.DataScope) (*models.Prescription, error)
	FindByID(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error)
	FindByIDForPrint(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error)
	List(in ListInput, scope *models.DataScope) ([]models.Prescription, error)
	CreateWithItems(p *models.Prescription, items []models.PrescriptionItem, actorID uuid.UUID) error
	UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Prescription, error)
	FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error)
	FindEncounterByID(id uuid.UUID, scope *models.DataScope) (*models.Encounter, error)

	// Verify moves PRESCRIBED → VERIFIED. Repeating the call is idempotent
	// (duplicate=true, no extra history row).
	Verify(id uuid.UUID, userID uuid.UUID, scope *models.DataScope) (*models.Prescription, bool, error)
	// Cancel moves PRESCRIBED/VERIFIED/PARTIALLY_DISPENSED → CANCELLED with a
	// mandatory reason. Repeating the call is idempotent.
	Cancel(id uuid.UUID, userID uuid.UUID, reason string, scope *models.DataScope) (*models.Prescription, bool, error)
	// ListStatusHistory returns the immutable transition trail, oldest first.
	ListStatusHistory(id uuid.UUID, scope *models.DataScope) ([]models.PrescriptionStatusHistory, error)
}

type repository struct {
	db *gorm.DB
}

// NewRepository builds a Repository backed by GORM/PostgreSQL.
func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

// doctorScope restricts prescriptions to the ones written by the given
// doctor (via the encounter's treating doctor). No-op for non-doctors.
func doctorScope(query *gorm.DB, scope *models.DataScope) *gorm.DB {
	if scope != nil && scope.DoctorID != nil {
		return query.Where("EXISTS (SELECT 1 FROM encounters e WHERE e.id = prescriptions.encounter_id AND e.doctor_id = ? AND e.deleted_at IS NULL)", *scope.DoctorID)
	}
	return query
}

// preloadUsers loads the actor names the UI shows next to verified/cancelled.
func preloadUsers(q *gorm.DB) *gorm.DB {
	return q.
		Preload("VerifiedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("CancelledBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() })
}

// preloadHistory loads the full trail for detail/verify/cancel responses.
func preloadHistory(q *gorm.DB) *gorm.DB {
	return q.
		Preload("StatusHistory", func(db *gorm.DB) *gorm.DB { return db.Order("created_at asc") }).
		Preload("StatusHistory.ChangedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() })
}

func (r *repository) FindByEncounterID(encounterID uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	var p models.Prescription
	query := preloadHistory(preloadUsers(
		r.db.Preload("Doctor.User").Preload("Items"))).
		Where("encounter_id = ?", encounterID)
	query = doctorScope(query, scope)
	err := query.First(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &p, err
}

func (r *repository) FindByID(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	var p models.Prescription
	query := preloadHistory(preloadUsers(
		r.db.Preload("Doctor.User").Preload("Items"))).
		Where("id = ?", id)
	query = doctorScope(query, scope)
	err := query.First(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &p, err
}

// FindByIDForPrint loads a prescription with everything the printable
// slip needs: patient, department, doctor and each medicine line.
func (r *repository) FindByIDForPrint(id uuid.UUID, scope *models.DataScope) (*models.Prescription, error) {
	var p models.Prescription
	query := preloadUsers(r.db.
		Preload("Encounter.Patient").
		Preload("Encounter.Department").
		Preload("Encounter.Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Encounter.Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Items")).
		Where("prescriptions.id = ?", id)
	query = doctorScope(query, scope)
	err := query.First(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &p, err
}

func (r *repository) CreateWithItems(p *models.Prescription, items []models.PrescriptionItem, actorID uuid.UUID) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(p).Error; err != nil {
			return err
		}
		for i := range items {
			items[i].PrescriptionID = p.ID
			if err := tx.Create(&items[i]).Error; err != nil {
				return err
			}
		}
		// Record the birth of the prescription so the trail starts at PRESCRIBED
		// (previous status is empty because it did not exist before).
		return tx.Create(&models.PrescriptionStatusHistory{
			PrescriptionID:  p.ID,
			FromStatus:      "",
			ToStatus:        models.PrescriptionPrescribed,
			Reason:          "Prescription created",
			ChangedByUserID: actorID,
		}).Error
	})
}

// List returns prescriptions for the pharmacy dispensing queue, newest
// first. Optional search matches patient full name or UHID; optional status
// narrows to one of the five lifecycle statuses.
func (r *repository) List(in ListInput, scope *models.DataScope) ([]models.Prescription, error) {
	var list []models.Prescription
	q := preloadUsers(r.db.Model(&models.Prescription{}).
		Preload("Encounter.Patient").
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Items"))
	q = doctorScope(q, scope)
	if in.Status != "" {
		q = q.Where("status = ?", in.Status)
	}
	if in.PatientID != "" {
		q = q.Where(
			"EXISTS (SELECT 1 FROM encounters e WHERE e.id = prescriptions.encounter_id AND e.patient_id = ?)",
			in.PatientID,
		)
	}
	if in.Search != "" {
		like := "%" + in.Search + "%"
		q = q.Where(
			"EXISTS (SELECT 1 FROM encounters e JOIN patients p ON p.id = e.patient_id WHERE e.id = prescriptions.encounter_id AND (p.full_name ILIKE ? OR p.uh_id ILIKE ?))",
			like, like,
		)
	}
	if err := q.Order("created_at DESC").Limit(100).Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

// UpdateStatus is kept only for backwards compatibility with older tests.
// HTTP status changes are disabled; the lifecycle is driven by Verify,
// Cancel and the dispensing workflow.
//
// Deprecated: use Verify/Cancel/CreateDispensing.
func (r *repository) UpdateStatus(id uuid.UUID, status string, scope *models.DataScope) (*models.Prescription, error) {
	query := r.db.Model(&models.Prescription{})
	query = doctorScope(query, scope)
	result := query.Where("id = ?", id).Update("status", status)
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrNotFound
	}
	return r.FindByID(id, scope)
}

// Verify transitions PRESCRIBED → VERIFIED under a row lock.
func (r *repository) Verify(id uuid.UUID, userID uuid.UUID, scope *models.DataScope) (*models.Prescription, bool, error) {
	return r.transition(id, models.PrescriptionVerified, "", userID, scope)
}

// Cancel transitions PRESCRIBED/VERIFIED/PARTIALLY_DISPENSED → CANCELLED.
// Dispensed quantities, batch movements and the pharmacy bill are deliberately
// left untouched — physical returns go through the medicine-return workflow.
func (r *repository) Cancel(id uuid.UUID, userID uuid.UUID, reason string, scope *models.DataScope) (*models.Prescription, bool, error) {
	if reason == "" {
		return nil, false, ErrCancellationReasonRequired
	}
	return r.transition(id, models.PrescriptionCancelled, reason, userID, scope)
}

// transition is the only writer of lifecycle status changes. It locks the row,
// validates the transition, guards fully-dispensed cancellations, and appends
// the audit row inside the same transaction.
func (r *repository) transition(id uuid.UUID, to string, reason string, userID uuid.UUID, scope *models.DataScope) (*models.Prescription, bool, error) {
	duplicate := false
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var rx models.Prescription
		query := tx.Clauses(clause.Locking{Strength: "UPDATE"})
		query = doctorScope(query, scope)
		if err := query.First(&rx, "prescriptions.id = ?", id).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}

		// Idempotent replay: the requested status is already in place.
		if rx.Status == to {
			duplicate = true
			return nil
		}

		if to == models.PrescriptionCancelled {
			if rx.Status == models.PrescriptionDispensed {
				return ErrFullyDispensed
			}
			// Defence in depth: even if the cached status is stale, never
			// cancel a prescription whose lines are all fully issued.
			var items []models.PrescriptionItem
			if err := tx.Where("prescription_id = ?", rx.ID).Find(&items).Error; err != nil {
				return err
			}
			if len(items) > 0 {
				hasQuantity := false
				fully := true
				for _, it := range items {
					if it.Quantity <= 0 {
						continue
					}
					hasQuantity = true
					if it.DispensedQty < it.Quantity {
						fully = false
						break
					}
				}
				if hasQuantity && fully {
					return ErrFullyDispensed
				}
			}
		}

		if !models.CanTransitionPrescription(rx.Status, to) {
			return fmt.Errorf("%w: %s → %s", ErrInvalidTransition, rx.Status, to)
		}

		now := time.Now()
		updates := map[string]any{"status": to}
		switch to {
		case models.PrescriptionVerified:
			updates["verified_at"] = now
			updates["verified_by_user_id"] = userID
		case models.PrescriptionCancelled:
			updates["cancelled_at"] = now
			updates["cancelled_by_user_id"] = userID
			updates["cancellation_reason"] = reason
		}
		if err := tx.Model(&models.Prescription{}).Where("id = ?", rx.ID).Updates(updates).Error; err != nil {
			return err
		}

		return tx.Create(&models.PrescriptionStatusHistory{
			PrescriptionID:  rx.ID,
			FromStatus:      rx.Status,
			ToStatus:        to,
			Reason:          reason,
			ChangedByUserID: userID,
		}).Error
	})
	if err != nil {
		return nil, false, err
	}
	full, err := r.FindByID(id, scope)
	return full, duplicate, err
}

// ListStatusHistory returns the audit trail for one prescription, oldest first.
func (r *repository) ListStatusHistory(id uuid.UUID, scope *models.DataScope) ([]models.PrescriptionStatusHistory, error) {
	// Re-use FindByID so the doctor data scope is applied before exposing history.
	if _, err := r.FindByID(id, scope); err != nil {
		return nil, err
	}
	var history []models.PrescriptionStatusHistory
	err := r.db.
		Preload("ChangedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Where("prescription_id = ?", id).
		Order("created_at asc").
		Find(&history).Error
	return history, err
}

func (r *repository) FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error) {
	var doctor models.Doctor
	err := r.db.Preload("User").First(&doctor, "user_id = ?", userID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &doctor, err
}

func (r *repository) FindEncounterByID(id uuid.UUID, scope *models.DataScope) (*models.Encounter, error) {
	var enc models.Encounter
	query := r.db.Where("id = ?", id)
	if scope != nil && scope.DoctorID != nil {
		query = query.Where("doctor_id = ?", *scope.DoctorID)
	}
	err := query.First(&enc).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &enc, err
}
