package models

import "github.com/google/uuid"

// PageSetting controls whether one staff-facing application module is
// available. It is deliberately separate from role permissions: an enabled
// module still requires normal RBAC, while a disabled module overrides every
// role permission.
//
// AHMS is currently single-tenant (DataScope contains role/doctor scope only),
// so these settings are global. A future tenant model can add TenantID without
// changing the stable PageKey contract used by the frontend and middleware.
type PageSetting struct {
	BaseModel

	PageKey    string `gorm:"type:varchar(80);uniqueIndex;not null" json:"page_key"`
	PageName   string `gorm:"type:varchar(120);not null" json:"page_name"`
	RoutePath  string `gorm:"type:varchar(200);not null" json:"route_path"`
	Category   string `gorm:"type:varchar(80);not null;index" json:"category"`
	Description string `gorm:"type:text" json:"description"`
	Enabled    bool   `gorm:"not null;default:true;index" json:"enabled"`

	LastUpdatedByUserID *uuid.UUID `gorm:"type:uuid;index;column:last_updated_by" json:"last_updated_by,omitempty"`
	LastUpdatedBy       *User      `gorm:"foreignKey:LastUpdatedByUserID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL" json:"-"`
}

func (PageSetting) TableName() string { return "page_settings" }
