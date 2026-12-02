package notifications

import (
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Service contains notification business logic.
type Service interface {
	List(userID uuid.UUID, unreadOnly bool, category string, limit, offset int) ([]models.Notification, int64, error)
	UnreadCount(userID uuid.UUID) (int64, error)
	MarkRead(userID, id uuid.UUID) error
	MarkAllRead(userID uuid.UUID) error
	Delete(userID, id uuid.UUID) error

	// Dispatch creates a persisted, user-scoped notification for every
	// recipient authorized for the given event type. Unknown event types
	// are rejected (fail-closed).
	Dispatch(eventType, title, message, category, link, priority string, meta map[string]interface{}) error

	// DispatchToUsers creates a persisted, user-scoped notification ONLY for
	// the specified active user IDs whose roles authorize notification.view
	// and the event's permission.
	DispatchToUsers(userIDs []uuid.UUID, eventType, title, message, category, link, priority string, meta map[string]interface{}) error
}

type service struct {
	repo Repository
	db   *gorm.DB
}

func NewService(repo Repository, db *gorm.DB) Service {
	return &service{repo: repo, db: db}
}

func (s *service) List(userID uuid.UUID, unreadOnly bool, category string, limit, offset int) ([]models.Notification, int64, error) {
	return s.repo.List(userID, unreadOnly, category, limit, offset)
}

func (s *service) UnreadCount(userID uuid.UUID) (int64, error) {
	return s.repo.UnreadCount(userID)
}

func (s *service) MarkRead(userID, id uuid.UUID) error {
	return s.repo.MarkRead(userID, id)
}

func (s *service) MarkAllRead(userID uuid.UUID) error {
	return s.repo.MarkAllRead(userID)
}

func (s *service) Delete(userID, id uuid.UUID) error {
	return s.repo.Delete(userID, id)
}

// eventPermission mirrors websocket/filter.go's eventPermissions. Duplicated
// here intentionally so the notification service can resolve recipients
// without importing the websocket package's internal map.
var eventPermission = map[string]string{
	"NEW_APPOINTMENT":            "appointment.view",
	"appointment_updated":        "appointment.view",
	"encounter_created":          "encounter.view",
	"encounter_updated":          "encounter.view",
	"PATIENT_REGISTERED":         "patient.view",
	"PATIENT_ADMITTED":           "admission.view",
	"BED_TRANSFERRED":            "admission.view",
	"PATIENT_DISCHARGED":         "admission.view",
	"ADMISSION_UPDATED":          "admission.view",
	"BILL_CREATED":               "billing.view",
	"BILL_PAYMENT":               "billing.view",
	"BILL_REFUND":                "billing.view",
	"IPD_MED_ORDER_CREATED":      "ipd.medication.order",
	"IPD_MED_ORDER_VERIFIED":     "ipd.medication.verify",
	"IPD_MED_ORDER_UPDATED":      "ipd.medication.order",
	"IPD_MED_ORDER_DISCONTINUED": "ipd.medication.order",
	"IPD_MED_ADMINISTERED":       "ipd.medication.administer",
	"REFERRAL_CREATED":           "referral.view",
	"REFERRAL_STATUS_UPDATED":    "referral.view",
}

func (s *service) Dispatch(eventType, title, message, category, link, priority string, meta map[string]interface{}) error {
	perm, ok := eventPermission[eventType]
	if !ok {
		// Fail-closed: unknown event types are never delivered.
		return nil
	}

	// Find every active user whose role holds both notification.view and the
	// event-specific permission.
	var users []models.User
	if err := s.db.Preload("Role.Permissions").Where("is_active = ?", true).Find(&users).Error; err != nil {
		return err
	}
	return s.persistForUsers(users, eventType, perm, title, message, category, link, priority, meta)
}

func (s *service) DispatchToUsers(userIDs []uuid.UUID, eventType, title, message, category, link, priority string, meta map[string]interface{}) error {
	perm, ok := eventPermission[eventType]
	if !ok {
		return nil
	}
	unique := make([]uuid.UUID, 0, len(userIDs))
	seen := make(map[uuid.UUID]struct{}, len(userIDs))
	for _, id := range userIDs {
		if id == uuid.Nil {
			continue
		}
		if _, exists := seen[id]; exists {
			continue
		}
		seen[id] = struct{}{}
		unique = append(unique, id)
	}
	if len(unique) == 0 {
		return nil
	}

	var users []models.User
	if err := s.db.Preload("Role.Permissions").Where("id IN ? AND is_active = ?", unique, true).Find(&users).Error; err != nil {
		return err
	}
	return s.persistForUsers(users, eventType, perm, title, message, category, link, priority, meta)
}

func (s *service) persistForUsers(users []models.User, eventType, perm, title, message, category, link, priority string, meta map[string]interface{}) error {
	if priority == "" {
		priority = "normal"
	}
	now := time.Now()
	for i := range users {
		u := &users[i]
		if !hasPermission(u, "notification.view") {
			continue
		}
		if !hasPermission(u, perm) {
			continue
		}
		// Persist a user-scoped notification row.
		n := &models.Notification{
			UserID:    u.ID,
			EventType: eventType,
			Title:     title,
			Message:   message,
			Category:  category,
			Link:      link,
			Priority:  priority,
			Meta:      models.JSONB(meta),
		}
		n.CreatedAt = now
		if err := s.repo.Create(n); err != nil {
			continue
		}
	}

	// NOTE: realtime delivery happens over the authenticated, role-filtered
	// WebSocket hub in the calling handler; Dispatch only persists the
	// per-user rows. Broadcasting here too would deliver the same event
	// twice to every authorized session.
	return nil
}

func hasPermission(u *models.User, name string) bool {
	for _, p := range u.Role.Permissions {
		if p.Name == name {
			return true
		}
	}
	return false
}
