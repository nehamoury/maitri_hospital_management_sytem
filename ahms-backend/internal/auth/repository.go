package auth

import (
	"errors"
	"time"

	"github.com/ahms/backend/internal/models"
	"gorm.io/gorm"
)

// ErrUserNotFound is returned when no active user matches the given
// lookup criteria.
var ErrUserNotFound = errors.New("user not found")

// ErrDuplicateEmail is returned when updating a profile would collide
// with another user's email address.
var ErrDuplicateEmail = errors.New("a user with this email already exists")

// Repository is the data-access layer for authentication. It reads users
// for sessions and supports the small set of self-service writes needed
// by /auth/me (profile update + password change); account administration
// lives in the users module.
type Repository interface {
	FindActiveUserByEmail(email string) (*models.User, error)
	FindUserByID(id string) (*models.User, error)
	EmailTaken(email, excludeID string) bool
	UpdateProfile(id, fullName, email, mobile string) error
	SetPassword(id, hash string) error

	// Persistent refresh-token store.
	StoreRefreshToken(entry models.RefreshToken) error
	FindRefreshTokenByHash(hash string) (*models.RefreshToken, error)
	RevokeRefreshToken(hash, reason string) error
	RevokeRefreshTokensForUser(userID, reason string) error
	PruneExpiredRefreshTokens() error
}

type repository struct {
	db *gorm.DB
}

// NewRepository builds a Repository backed by GORM/PostgreSQL.
func NewRepository(db *gorm.DB) Repository {
	return &repository{db: db}
}

func (r *repository) FindActiveUserByEmail(identifier string) (*models.User, error) {
	var user models.User
	err := r.db.Preload("Role.Permissions").
		Where("(lower(email) = lower(?) OR mobile = ?) AND is_active = ?", identifier, identifier, true).
		First(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *repository) FindUserByID(id string) (*models.User, error) {
	var user models.User
	err := r.db.Preload("Role.Permissions").
		Where("id = ? AND is_active = ?", id, true).
		First(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, err
	}
	return &user, nil
}

// EmailTaken reports whether any user other than excludeID uses the email.
func (r *repository) EmailTaken(email, excludeID string) bool {
	var count int64
	r.db.Model(&models.User{}).
		Where("lower(email) = lower(?) AND id <> ?", email, excludeID).
		Count(&count)
	return count > 0
}

// UpdateProfile persists the caller's edited profile fields.
func (r *repository) UpdateProfile(id, fullName, email, mobile string) error {
	return r.db.Model(&models.User{}).Where("id = ?", id).Updates(map[string]interface{}{
		"full_name": fullName,
		"email":     email,
		"mobile":    mobile,
	}).Error
}

// SetPassword replaces the stored password hash for a user and clears
// the must-change-password lock in the same write.
func (r *repository) StoreRefreshToken(entry models.RefreshToken) error {
	return r.db.Create(&entry).Error
}

func (r *repository) FindRefreshTokenByHash(hash string) (*models.RefreshToken, error) {
	var token models.RefreshToken
	if err := r.db.First(&token, "token_hash = ?", hash).Error; err != nil {
		return nil, err
	}
	return &token, nil
}

func (r *repository) RevokeRefreshToken(hash, reason string) error {
	now := time.Now()
	return r.db.Model(&models.RefreshToken{}).
		Where("token_hash = ? AND revoked_at IS NULL", hash).
		Updates(map[string]interface{}{"revoked_at": now, "revoked_reason": reason}).Error
}

func (r *repository) RevokeRefreshTokensForUser(userID, reason string) error {
	now := time.Now()
	return r.db.Model(&models.RefreshToken{}).
		Where("user_id = ? AND revoked_at IS NULL", userID).
		Updates(map[string]interface{}{"revoked_at": now, "revoked_reason": reason}).Error
}

func (r *repository) PruneExpiredRefreshTokens() error {
	return r.db.Where("expires_at < NOW()").Delete(&models.RefreshToken{}).Error
}

func (r *repository) SetPassword(id, hash string) error {
	return r.db.Model(&models.User{}).Where("id = ?", id).Updates(map[string]interface{}{
		"password_hash":        hash,
		"must_change_password": false,
	}).Error
}
