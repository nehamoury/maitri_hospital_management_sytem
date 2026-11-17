package models

import (
	"time"

	"github.com/google/uuid"
)

// RefreshToken is a persisted hash of an issued refresh-token JWT.
// It exists so that logout and password-change can revoke sessions
// durably — the in-memory access-token blacklist only works until
// the process exits.
type RefreshToken struct {
	BaseModel
	UserID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"-"`
	TokenHash     string     `gorm:"type:varchar(64);uniqueIndex;not null" json:"-"`
	ExpiresAt     time.Time  `gorm:"type:timestamptz;not null" json:"-"`
	RevokedAt     *time.Time `gorm:"type:timestamptz" json:"-"`
	RevokedReason string     `gorm:"type:varchar(30)" json:"-"`
}

func (RefreshToken) TableName() string { return "refresh_tokens" }
