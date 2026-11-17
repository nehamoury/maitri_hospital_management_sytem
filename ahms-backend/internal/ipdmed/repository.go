package ipdmed

import (
	"errors"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// ErrNotFound is returned when an id doesn't match any row.
var ErrNotFound = errors.New("record not found")

// ErrInvalidState is returned for illegal order/MAR transitions.
var ErrInvalidState = errors.New("invalid state transition")

// ErrInvalidInput is returned when a payload value cannot be interpreted.
var ErrInvalidInput = errors.New("invalid input")

// ErrDuplicateDose is returned when a scheduled dose is recorded twice.
var ErrDuplicateDose = errors.New("this scheduled dose has already been recorded")

// ErrAdministrationExceedsIssued is returned when a nurse tries to record more
// GIVEN administrations than the quantity actually issued.
var ErrAdministrationExceedsIssued = errors.New("administration exceeds the quantity issued for this order")

// Repository is the data-access layer for the IPD medication workflow.
type Repository interface {
	// Orders.
	CreateOrder(o *models.IPDMedicationOrder) error
	FindOrderByID(id uuid.UUID) (*models.IPDMedicationOrder, error)
	ListOrdersByAdmission(admissionID uuid.UUID, scope *models.DataScope) ([]models.IPDMedicationOrder, error)
	ListOrdersByPatient(patientID uuid.UUID, scope *models.DataScope) ([]models.IPDMedicationOrder, error)
	UpdateOrder(o *models.IPDMedicationOrder) error
	CreateOrderVersion(v *models.IPDMedicationOrderVersion) error
	ListOrderVersions(orderID uuid.UUID) ([]models.IPDMedicationOrderVersion, error)

	// Reference lookups.
	FindAdmissionByID(id uuid.UUID, scope *models.DataScope) (*models.Admission, error)
	FindMedicineByID(id uuid.UUID) (*models.Medicine, error)
	FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error)

	// MAR.
	CreateAdministration(a *models.IPDMedicationAdministration) error
	FindAdministrationByOrderSlot(orderID uuid.UUID, date time.Time, slot string) (*models.IPDMedicationAdministration, error)
	ListAdministrationsByAdmission(admissionID uuid.UUID) ([]models.IPDMedicationAdministration, error)
	ListAdministrationsByOrder(orderID uuid.UUID) ([]models.IPDMedicationAdministration, error)

	// Handwritten prescription documents.
	CreateDocument(d *models.IPDPrescriptionDocument) error
	FindDocumentByID(id uuid.UUID) (*models.IPDPrescriptionDocument, error)
	ListDocumentsByAdmission(admissionID uuid.UUID, scope *models.DataScope) ([]models.IPDPrescriptionDocument, error)
	UpdateDocument(d *models.IPDPrescriptionDocument) error
}

type repository struct {
	db *gorm.DB
}

// NewRepository builds a Repository backed by GORM.
func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

func isNotFound(err error) bool {
	return errors.Is(err, gorm.ErrRecordNotFound)
}

func wrapErr(err error) error {
	if isNotFound(err) {
		return ErrNotFound
	}
	return err
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

func (r *repository) CreateOrder(o *models.IPDMedicationOrder) error {
	return r.db.Create(o).Error
}

func (r *repository) FindOrderByID(id uuid.UUID) (*models.IPDMedicationOrder, error) {
	var o models.IPDMedicationOrder
	err := r.db.
		Preload("Patient").
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Medicine").
		Preload("VerifiedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("DiscontinuedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("CancelledBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("CreatedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		First(&o, "id = ?", id).Error
	return &o, wrapErr(err)
}

func (r *repository) ListOrdersByAdmission(admissionID uuid.UUID, scope *models.DataScope) ([]models.IPDMedicationOrder, error) {
	q := r.db.
		Preload("Patient").
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Medicine").
		Preload("VerifiedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("CreatedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Where("admission_id = ?", admissionID).
		Order("created_at desc")
	r.applyDoctorScope(q, scope)
	var list []models.IPDMedicationOrder
	err := q.Find(&list).Error
	return list, err
}

func (r *repository) ListOrdersByPatient(patientID uuid.UUID, scope *models.DataScope) ([]models.IPDMedicationOrder, error) {
	q := r.db.
		Preload("Patient").
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Medicine").
		Preload("VerifiedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("CreatedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Where("patient_id = ?", patientID).
		Order("created_at desc")
	r.applyDoctorScope(q, scope)
	var list []models.IPDMedicationOrder
	err := q.Find(&list).Error
	return list, err
}

// applyDoctorScope restricts a query to admissions where the scoped doctor is
// the treating doctor. Nurses, pharmacists and admins are unscoped.
func (r *repository) applyDoctorScope(q *gorm.DB, scope *models.DataScope) {
	if scope != nil && scope.DoctorID != nil {
		q = q.Where("admission_id IN (SELECT id FROM admissions WHERE doctor_id = ? AND deleted_at IS NULL)", *scope.DoctorID)
	}
}

func (r *repository) UpdateOrder(o *models.IPDMedicationOrder) error {
	return r.db.Save(o).Error
}

func (r *repository) CreateOrderVersion(v *models.IPDMedicationOrderVersion) error {
	return r.db.Create(v).Error
}

func (r *repository) ListOrderVersions(orderID uuid.UUID) ([]models.IPDMedicationOrderVersion, error) {
	var versions []models.IPDMedicationOrderVersion
	err := r.db.Preload("ChangedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Where("order_id = ?", orderID).
		Order("version asc").
		Find(&versions).Error
	return versions, err
}

// ---------------------------------------------------------------------------
// Reference lookups
// ---------------------------------------------------------------------------

func (r *repository) FindAdmissionByID(id uuid.UUID, scope *models.DataScope) (*models.Admission, error) {
	q := r.db.
		Preload("Patient").
		Preload("Department").
		Preload("Doctor", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Doctor.User", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Bed.Ward").
		Where("id = ?", id)
	if scope != nil && scope.DoctorID != nil {
		q = q.Where("doctor_id = ?", *scope.DoctorID)
	}
	var a models.Admission
	err := q.First(&a).Error
	return &a, wrapErr(err)
}

func (r *repository) FindMedicineByID(id uuid.UUID) (*models.Medicine, error) {
	var m models.Medicine
	err := r.db.First(&m, "id = ?", id).Error
	return &m, wrapErr(err)
}

func (r *repository) FindDoctorByUserID(userID uuid.UUID) (*models.Doctor, error) {
	var d models.Doctor
	err := r.db.Preload("User").First(&d, "user_id = ?", userID).Error
	return &d, wrapErr(err)
}

// ---------------------------------------------------------------------------
// MAR
// ---------------------------------------------------------------------------

func (r *repository) CreateAdministration(a *models.IPDMedicationAdministration) error {
	return r.db.Create(a).Error
}

func (r *repository) FindAdministrationByOrderSlot(orderID uuid.UUID, date time.Time, slot string) (*models.IPDMedicationAdministration, error) {
	var a models.IPDMedicationAdministration
	err := r.db.Preload("Nurse", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Where("order_id = ? AND scheduled_date = ? AND scheduled_slot = ?", orderID, date, slot).
		First(&a).Error
	return &a, wrapErr(err)
}

func (r *repository) ListAdministrationsByAdmission(admissionID uuid.UUID) ([]models.IPDMedicationAdministration, error) {
	var list []models.IPDMedicationAdministration
	err := r.db.Preload("Nurse", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Order").
		Where("admission_id = ?", admissionID).
		Order("scheduled_date asc, scheduled_slot asc").
		Find(&list).Error
	return list, err
}

func (r *repository) ListAdministrationsByOrder(orderID uuid.UUID) ([]models.IPDMedicationAdministration, error) {
	var list []models.IPDMedicationAdministration
	err := r.db.Preload("Nurse", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Where("order_id = ?", orderID).
		Order("scheduled_date asc, scheduled_slot asc").
		Find(&list).Error
	return list, err
}

// ---------------------------------------------------------------------------
// Handwritten prescription documents
// ---------------------------------------------------------------------------

func (r *repository) CreateDocument(d *models.IPDPrescriptionDocument) error {
	return r.db.Create(d).Error
}

func (r *repository) FindDocumentByID(id uuid.UUID) (*models.IPDPrescriptionDocument, error) {
	var d models.IPDPrescriptionDocument
	err := r.db.
		Preload("UploadedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("TranscribedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("VerifiedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		First(&d, "id = ?", id).Error
	return &d, wrapErr(err)
}

func (r *repository) ListDocumentsByAdmission(admissionID uuid.UUID, scope *models.DataScope) ([]models.IPDPrescriptionDocument, error) {
	q := r.db.
		Preload("UploadedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("TranscribedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("VerifiedBy", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Where("admission_id = ?", admissionID).
		Order("created_at desc")
	if scope != nil && scope.DoctorID != nil {
		q = q.Where("admission_id IN (SELECT id FROM admissions WHERE doctor_id = ? AND deleted_at IS NULL)", *scope.DoctorID)
	}
	var list []models.IPDPrescriptionDocument
	err := q.Find(&list).Error
	return list, err
}

func (r *repository) UpdateDocument(d *models.IPDPrescriptionDocument) error {
	return r.db.Save(d).Error
}
