package pagesettings

import (
	"errors"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var ErrNotFound = errors.New("page setting not found")

// Repository isolates PostgreSQL operations for the page settings service.
type Repository interface {
	Seed(definitions []Definition) error
	List() ([]models.PageSetting, error)
	UpdateEnabled(key string, enabled bool, userID uuid.UUID) (*models.PageSetting, bool, error)
}

type repository struct{ db *gorm.DB }

func NewRepository(db *gorm.DB) Repository { return &repository{db: db} }

// Seed inserts new registry entries using each definition's default state.
// Existing enabled state and last-updated audit fields are never overwritten.
// Metadata is synchronized with UpdateColumns so startup does not falsely
// change UpdatedAt.
func (r *repository) Seed(definitions []Definition) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		for _, definition := range definitions {
			var setting models.PageSetting
			err := tx.Where("page_key = ?", definition.Key).First(&setting).Error
			if errors.Is(err, gorm.ErrRecordNotFound) {
				setting = models.PageSetting{
					PageKey: definition.Key, PageName: definition.Name,
					RoutePath: definition.RoutePath, Category: definition.Category,
					Description: definition.Description, Enabled: !definition.DisabledByDefault,
				}
				// Enabled carries a default:true tag on the model, which makes
				// GORM omit a false value on insert; Select forces the column
				// so disabled-by-default rows actually seed as disabled.
				// ID must be in the select list too: BaseModel assigns the UUID
				// in BeforeCreate, and a restricted Select that omits ID writes
				// a NULL primary key (fatal on a fresh database).
				if err := tx.Select("ID", "PageKey", "PageName", "RoutePath", "Category", "Description", "Enabled").
					Create(&setting).Error; err != nil {
					return err
				}
				continue
			}
			if err != nil {
				return err
			}
			if err := tx.Model(&models.PageSetting{}).
				Where("id = ?", setting.ID).
				UpdateColumns(map[string]interface{}{
					"page_name": definition.Name, "route_path": definition.RoutePath,
					"category": definition.Category, "description": definition.Description,
				}).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *repository) List() ([]models.PageSetting, error) {
	var settings []models.PageSetting
	err := r.db.Preload("LastUpdatedBy").Order("category asc, page_name asc").Find(&settings).Error
	return settings, err
}

func (r *repository) UpdateEnabled(key string, enabled bool, userID uuid.UUID) (*models.PageSetting, bool, error) {
	var setting models.PageSetting
	changed := false
	err := r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("page_key = ?", key).First(&setting).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if setting.Enabled == enabled {
			return nil
		}
		changed = true
		now := time.Now()
		if err := tx.Model(&setting).Updates(map[string]interface{}{
			"enabled": enabled, "last_updated_by": userID, "updated_at": now,
		}).Error; err != nil {
			return err
		}
		setting.Enabled = enabled
		setting.LastUpdatedByUserID = &userID
		setting.UpdatedAt = now
		return nil
	})
	if err != nil {
		return nil, false, err
	}
	if err := r.db.Preload("LastUpdatedBy").First(&setting, "id = ?", setting.ID).Error; err != nil {
		return nil, false, err
	}
	return &setting, changed, nil
}
