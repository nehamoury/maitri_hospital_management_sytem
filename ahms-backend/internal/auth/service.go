package auth

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/ahms/backend/internal/middleware"
	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
)

// ErrInvalidCredentials is returned for any wrong email/password
// combination. It is deliberately identical whether the email doesn't
// exist or the password is wrong, so the API never reveals which one
// failed (prevents user enumeration).
var ErrInvalidCredentials = errors.New("invalid email or password")

// Service contains authentication business logic, independent of the
// HTTP layer.
type Service interface {
	Login(email, password string) (*LoginResponse, error)
	Refresh(refreshToken string) (*LoginResponse, error)
	CurrentUser(id string) (*UserResponse, error)
	UpdateProfile(userID string, req UpdateProfileRequest) (*UserResponse, error)
	ChangePassword(userID, oldPassword, newPassword string) (*LoginResponse, error)
	Logout(accessToken, refreshToken string)
}

type service struct {
	repo       Repository
	jwtManager *utils.JWTManager
	blacklist  *middleware.TokenBlacklist
}

// NewService builds a Service.
func NewService(repo Repository, jwtManager *utils.JWTManager, blacklist *middleware.TokenBlacklist) Service {
	return &service{repo: repo, jwtManager: jwtManager, blacklist: blacklist}
}

func (s *service) Login(email, password string) (*LoginResponse, error) {
	user, err := s.repo.FindActiveUserByEmail(email)
	if err != nil {
		if errors.Is(err, ErrUserNotFound) {
			return nil, ErrInvalidCredentials
		}
		return nil, err
	}

	if !utils.CheckPassword(user.PasswordHash, password) {
		return nil, ErrInvalidCredentials
	}

	// Opportunistically clean out expired refresh tokens. Failure here must
	// never block a login.
	_ = s.repo.PruneExpiredRefreshTokens()

	return s.issueTokens(user)
}

func (s *service) Refresh(refreshToken string) (*LoginResponse, error) {
	claims, err := s.jwtManager.Parse(refreshToken)
	if err != nil {
		return nil, utils.ErrInvalidToken
	}
	if claims.TokenType != "refresh" {
		return nil, utils.ErrInvalidToken
	}

	// Verify the presented refresh token is one we actually issued and it is
	// still valid (rotation checked).
	hash := hashToken(refreshToken)
	stored, err := s.repo.FindRefreshTokenByHash(hash)
	if err != nil {
		// Unknown token — treat as possible token theft; revoke everything
		// for the user that this token is scoped to.
		_ = s.repo.RevokeRefreshTokensForUser(claims.UserID.String(), "refresh_replay")
		return nil, utils.ErrInvalidToken
	}
	if stored.RevokedAt != nil {
		_ = s.repo.RevokeRefreshTokensForUser(claims.UserID.String(), "refresh_replay")
		return nil, utils.ErrInvalidToken
	}
	if time.Now().After(stored.ExpiresAt) {
		return nil, utils.ErrInvalidToken
	}

	user, err := s.repo.FindUserByID(claims.UserID.String())
	if err != nil {
		return nil, utils.ErrInvalidToken
	}

	// Rotate: revoke this refresh token and issue a fresh pair.
	_ = s.repo.RevokeRefreshToken(hash, "rotation")
	return s.issueTokens(user)
}

func (s *service) CurrentUser(id string) (*UserResponse, error) {
	user, err := s.repo.FindUserByID(id)
	if err != nil {
		return nil, err
	}
	return toUserResponse(user), nil
}

// UpdateProfile edits the caller's own name/email/mobile. Changing the
// email to one already used by another active user is rejected.
func (s *service) UpdateProfile(userID string, req UpdateProfileRequest) (*UserResponse, error) {
	user, err := s.repo.FindUserByID(userID)
	if err != nil {
		return nil, err
	}
	if req.FullName != "" {
		user.FullName = req.FullName
	}
	if req.Mobile != "" {
		user.Mobile = req.Mobile
	}
	if req.Email != "" && !strings.EqualFold(req.Email, user.Email) {
		if s.repo.EmailTaken(req.Email, user.ID.String()) {
			return nil, ErrDuplicateEmail
		}
		user.Email = req.Email
	}
	if err := s.repo.UpdateProfile(user.ID.String(), user.FullName, user.Email, user.Mobile); err != nil {
		return nil, err
	}
	return toUserResponse(user), nil
}

// ChangePassword verifies the current password before replacing the hash.
// It clears the must-change-password lock and returns a fresh token pair
// so the client can continue the session without re-login.
func (s *service) ChangePassword(userID, oldPassword, newPassword string) (*LoginResponse, error) {
	if newPassword == "" || len(newPassword) < 6 {
		return nil, errors.New("new password must be at least 6 characters")
	}
	user, err := s.repo.FindUserByID(userID)
	if err != nil {
		return nil, err
	}
	if !utils.CheckPassword(user.PasswordHash, oldPassword) {
		return nil, ErrInvalidCredentials
	}
	hash, err := utils.HashPassword(newPassword)
	if err != nil {
		return nil, err
	}
	if err := s.repo.SetPassword(user.ID.String(), hash); err != nil {
		return nil, err
	}
	user.MustChangePassword = false
	// Password changes invalidate every previous session — the freshly issued
	// tokens that follow your ChangePassword() call remain valid.
	_ = s.repo.RevokeRefreshTokensForUser(user.ID.String(), "password_change")
	return s.issueTokens(user)
}

func (s *service) Logout(accessToken, refreshToken string) {
	s.blacklist.Add(accessToken, 60*time.Minute)
	// Persist the refresh-token revocation as well — the in-memory blacklist
	// only covers the access token, only until the process restarts.
	if strings.TrimSpace(refreshToken) != "" {
		_ = s.repo.RevokeRefreshToken(hashToken(strings.TrimSpace(refreshToken)), "logout")
		return
	}
	// No refresh token supplied: revoke every token we issued for this user.
	if jwtManager := s.jwtManager; jwtManager != nil {
		if claims, err := jwtManager.Parse(accessToken); err == nil {
			_ = s.repo.RevokeRefreshTokensForUser(claims.UserID.String(), "logout")
		}
	}
}

// hashToken is SHA-256 hex of a refresh token. We never store the raw token.
func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func (s *service) issueTokens(user *models.User) (*LoginResponse, error) {
	accessToken, err := s.jwtManager.GenerateAccessToken(user.ID, user.Email, user.Role.Name, user.MustChangePassword)
	if err != nil {
		return nil, err
	}
	refreshToken, err := s.jwtManager.GenerateRefreshToken(user.ID, user.Email, user.Role.Name, user.MustChangePassword)
	if err != nil {
		return nil, err
	}
	// Persist refresh-token state so rotation/logout/replay-detection works
	// across restarts. Failure to persist MUST fail login — otherwise we
	// would mint sessions that can never be revoked.
	claims, err := s.jwtManager.Parse(refreshToken)
	if err != nil {
		return nil, fmt.Errorf("failed to parse refresh token: %w", err)
	}
	if err := s.repo.StoreRefreshToken(models.RefreshToken{
		UserID:    user.ID,
		TokenHash: hashToken(refreshToken),
		ExpiresAt: claims.ExpiresAt.Time,
	}); err != nil {
		return nil, fmt.Errorf("failed to persist refresh token: %w", err)
	}

	return &LoginResponse{
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
		ExpiresIn:    3600,
		User:         *toUserResponse(user),
	}, nil
}

func toUserResponse(user *models.User) *UserResponse {
	permissions := make([]string, 0, len(user.Role.Permissions))
	for _, p := range user.Role.Permissions {
		permissions = append(permissions, p.Name)
	}
	return &UserResponse{
		ID:                 user.ID.String(),
		FullName:           user.FullName,
		Email:              user.Email,
		Mobile:             user.Mobile,
		RoleName:           user.Role.Name,
		MustChangePassword: user.MustChangePassword,
		Permissions:        permissions,
	}
}
