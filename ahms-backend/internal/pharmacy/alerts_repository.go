package pharmacy

import (
	"time"

	"github.com/ahms/backend/internal/models"
	"gorm.io/gorm"
)

// nearExpiryWindow is how far ahead a batch counts as "near expiry".
const nearExpiryWindow = 90 * 24 * time.Hour

// FindLowStockMedicines returns active medicines whose cached stock has fallen
// to or below their low-stock threshold (including out-of-stock).
func (r *repository) FindLowStockMedicines() ([]models.Medicine, error) {
	var list []models.Medicine
	err := r.db.Where("is_active = ? AND stock_qty <= low_stock_threshold", true).
		Order("stock_qty asc, name asc").
		Find(&list).Error
	return list, err
}

// FindExpiringBatches returns dispensable batches (ACTIVE, with remaining
// stock) that are already expired or will expire within the near-expiry window.
func (r *repository) FindExpiringBatches(now time.Time) (expired []models.MedicineBatch, nearExpiry []models.MedicineBatch, err error) {
	base := func(q *gorm.DB) *gorm.DB {
		return q.Model(&models.MedicineBatch{}).
			Preload("Medicine").
			Where("status = ?", models.BatchActive).
			Where("remaining_qty > ?", fefoEpsilon).
			Where("expiry_date IS NOT NULL")
	}
	if e := base(r.db).Where("expiry_date <= ?", now).Order("expiry_date asc").Find(&expired).Error; e != nil {
		return nil, nil, e
	}
	if e := base(r.db).Where("expiry_date > ? AND expiry_date <= ?", now, now.Add(nearExpiryWindow)).
		Order("expiry_date asc").Find(&nearExpiry).Error; e != nil {
		return nil, nil, e
	}
	return expired, nearExpiry, nil
}
