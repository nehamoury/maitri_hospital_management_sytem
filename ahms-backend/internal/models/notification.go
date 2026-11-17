package models

import (
	"time"

	"github.com/google/uuid"
)

// Notification is a persisted, user-scoped alert delivered over the REST
// API and (in real time) over the authenticated WebSocket stream. Each row
// belongs to exactly one recipient user; tenant isolation is enforced at the
// query layer.
type Notification struct {
	BaseModel
	UserID    uuid.UUID `gorm:"type:uuid;not null;index" json:"user_id"`
	User      User      `gorm:"foreignKey:UserID" json:"-"`
	EventType string    `gorm:"type:varchar(64);not null;index" json:"event_type"`
	Title     string    `gorm:"type:varchar(255);not null" json:"title"`
	Message   string    `gorm:"type:text" json:"message"`
	Category  string    `gorm:"type:varchar(40);index" json:"category"`
	Link      string    `gorm:"type:varchar(255)" json:"link"`
	Priority  string    `gorm:"type:varchar(16);default:'normal'" json:"priority"`
	Meta      JSONB     `gorm:"type:jsonb" json:"meta,omitempty"`

	ReadAt *time.Time `json:"read_at,omitempty"`
}

func (Notification) TableName() string {
	return "notifications"
}
