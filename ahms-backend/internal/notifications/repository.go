package notifications

import (
	"errors"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

var ErrNotFound = errors.New("notification not found")

type Repository interface {
	Create(n *models.Notification) error
	List(userID uuid.UUID, unreadOnly bool, category string, limit, offset int) ([]models.Notification, int64, error)
	UnreadCount(userID uuid.UUID) (int64, error)
	MarkRead(userID, id uuid.UUID) error
	MarkAllRead(userID uuid.UUID) error
	Delete(userID, id uuid.UUID) error
}

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

func (r *repository) Create(n *models.Notification) error {
	return r.db.Create(n).Error
}

func (r *repository) List(userID uuid.UUID, unreadOnly bool, category string, limit, offset int) ([]models.Notification, int64, error) {
	q := r.db.Where("user_id = ?", userID)
	if unreadOnly {
		q = q.Where("read_at IS NULL")
	}
	if category != "" {
		q = q.Where("category = ?", category)
	}
	var total int64
	if err := q.Model(&models.Notification{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var list []models.Notification
	if err := q.Order("created_at desc").Limit(limit).Offset(offset).Find(&list).Error; err != nil {
		return nil, 0, err
	}
	return list, total, nil
}

func (r *repository) UnreadCount(userID uuid.UUID) (int64, error) {
	var n int64
	err := r.db.Model(&models.Notification{}).Where("user_id = ? AND read_at IS NULL", userID).Count(&n).Error
	return n, err
}

func (r *repository) MarkRead(userID, id uuid.UUID) error {
	now := time.Now()
	res := r.db.Model(&models.Notification{}).Where("id = ? AND user_id = ? AND read_at IS NULL", id, userID).Update("read_at", now)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		// Either not found or already read; verify existence.
		var n models.Notification
		if err := r.db.Where("id = ? AND user_id = ?", id, userID).First(&n).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
	}
	return nil
}

func (r *repository) MarkAllRead(userID uuid.UUID) error {
	now := time.Now()
	return r.db.Model(&models.Notification{}).Where("user_id = ? AND read_at IS NULL", userID).Update("read_at", now).Error
}

func (r *repository) Delete(userID, id uuid.UUID) error {
	res := r.db.Where("id = ? AND user_id = ?", id, userID).Delete(&models.Notification{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}
