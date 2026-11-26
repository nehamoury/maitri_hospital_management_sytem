package doctorleaves

import (
	"errors"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

var ErrNotFound = errors.New("not found")

type Repository interface {
	// schedules
	CreateSchedule(s *models.DoctorSchedule) error
	FindSchedules(doctorID *uuid.UUID, weekday *int) ([]models.DoctorSchedule, error)
	FindScheduleByID(id uuid.UUID) (*models.DoctorSchedule, error)
	UpdateSchedule(s *models.DoctorSchedule) error
	DeleteSchedule(id uuid.UUID) error

	// leaves
	CreateLeave(l *models.DoctorLeave) error
	FindLeaves(doctorID *uuid.UUID, status string, from, to *time.Time) ([]models.DoctorLeave, error)
	FindLeaveByID(id uuid.UUID) (*models.DoctorLeave, error)
	UpdateLeave(l *models.DoctorLeave) error
}

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

func (r *repository) CreateSchedule(s *models.DoctorSchedule) error {
	return r.db.Create(s).Error
}
func (r *repository) FindSchedules(doctorID *uuid.UUID, weekday *int) ([]models.DoctorSchedule, error) {
	q := r.db.Preload("Doctor.User").Order("weekday asc, start_time asc")
	if doctorID != nil {
		q = q.Where("doctor_id = ?", *doctorID)
	}
	if weekday != nil {
		q = q.Where("weekday = ?", *weekday)
	}
	var rows []models.DoctorSchedule
	err := q.Find(&rows).Error
	return rows, err
}
func (r *repository) FindScheduleByID(id uuid.UUID) (*models.DoctorSchedule, error) {
	var s models.DoctorSchedule
	err := r.db.Preload("Doctor.User").First(&s, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &s, err
}
func (r *repository) UpdateSchedule(s *models.DoctorSchedule) error {
	return r.db.Save(s).Error
}
func (r *repository) DeleteSchedule(id uuid.UUID) error {
	return r.db.Delete(&models.DoctorSchedule{}, "id = ?", id).Error
}

func (r *repository) CreateLeave(l *models.DoctorLeave) error {
	return r.db.Create(l).Error
}
func (r *repository) FindLeaves(doctorID *uuid.UUID, status string, from, to *time.Time) ([]models.DoctorLeave, error) {
	q := r.db.Preload("Doctor.User").Preload("AppliedByUser").Preload("ApprovedByUser").Order("created_at desc")
	if doctorID != nil {
		q = q.Where("doctor_id = ?", *doctorID)
	}
	if status != "" {
		q = q.Where("status = ?", status)
	}
	if from != nil {
		q = q.Where("to_date >= ?", *from)
	}
	if to != nil {
		q = q.Where("from_date <= ?", *to)
	}
	var rows []models.DoctorLeave
	err := q.Find(&rows).Error
	return rows, err
}
func (r *repository) FindLeaveByID(id uuid.UUID) (*models.DoctorLeave, error) {
	var l models.DoctorLeave
	err := r.db.Preload("Doctor.User").Preload("AppliedByUser").Preload("ApprovedByUser").First(&l, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return &l, err
}
func (r *repository) UpdateLeave(l *models.DoctorLeave) error {
	return r.db.Save(l).Error
}