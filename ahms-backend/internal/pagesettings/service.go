package pagesettings

import (
	"errors"
	"sort"
	"sync"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

var ErrInvalidPageKey = errors.New("invalid page key")

// SettingResponse is the admin-facing shape of one page setting.
type SettingResponse struct {
	PageKey          string    `json:"page_key"`
	PageName         string    `json:"page_name"`
	RoutePath        string    `json:"route_path"`
	Category         string    `json:"category"`
	Description      string    `json:"description"`
	Enabled          bool      `json:"enabled"`
	LastUpdatedBy    string    `json:"last_updated_by,omitempty"`
	LastUpdatedAt    time.Time `json:"last_updated_at"`
}

// Service owns the in-memory read-through state used by request middleware.
// Writes persist first, then atomically refresh this cache.
type Service struct {
	repo    Repository
	mu      sync.RWMutex
	enabled map[string]bool
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo, enabled: make(map[string]bool, len(Definitions))}
}

// Initialize performs the additive, idempotent registry seed and loads the
// persisted enabled state. It must run before HTTP routes are served.
func (s *Service) Initialize() error {
	if err := s.repo.Seed(Definitions); err != nil {
		return err
	}
	return s.Refresh()
}

func (s *Service) Refresh() error {
	settings, err := s.repo.List()
	if err != nil {
		return err
	}
	next := make(map[string]bool, len(Definitions))
	for _, definition := range Definitions {
		next[definition.Key] = false // fail closed if a seeded row is missing
	}
	for _, setting := range settings {
		if _, known := DefinitionFor(setting.PageKey); known {
			next[setting.PageKey] = setting.Enabled
		}
	}
	s.mu.Lock()
	s.enabled = next
	s.mu.Unlock()
	return nil
}

func (s *Service) IsEnabled(key string) bool {
	if _, known := DefinitionFor(key); !known {
		return false
	}
	s.mu.RLock()
	enabled := s.enabled[key]
	s.mu.RUnlock()
	return enabled
}

func (s *Service) EnabledMap() map[string]bool {
	s.mu.RLock()
	out := make(map[string]bool, len(s.enabled))
	for key, enabled := range s.enabled {
		out[key] = enabled
	}
	s.mu.RUnlock()
	return out
}

func (s *Service) List() ([]SettingResponse, error) {
	settings, err := s.repo.List()
	if err != nil {
		return nil, err
	}
	order := make(map[string]int, len(Definitions))
	for i, definition := range Definitions {
		order[definition.Key] = i
	}
	sort.SliceStable(settings, func(i, j int) bool {
		return order[settings[i].PageKey] < order[settings[j].PageKey]
	})
	out := make([]SettingResponse, 0, len(settings))
	for _, setting := range settings {
		if _, known := DefinitionFor(setting.PageKey); !known {
			continue
		}
		updatedBy := ""
		if setting.LastUpdatedBy != nil {
			updatedBy = setting.LastUpdatedBy.FullName
		}
		out = append(out, SettingResponse{
			PageKey: setting.PageKey, PageName: setting.PageName,
			RoutePath: setting.RoutePath, Category: setting.Category,
			Description: setting.Description, Enabled: setting.Enabled,
			LastUpdatedBy: updatedBy, LastUpdatedAt: setting.UpdatedAt,
		})
	}
	return out, nil
}

func (s *Service) SetEnabled(key string, enabled bool, userID uuid.UUID) (*SettingResponse, bool, error) {
	if _, known := DefinitionFor(key); !known {
		return nil, false, ErrInvalidPageKey
	}
	setting, changed, err := s.repo.UpdateEnabled(key, enabled, userID)
	if err != nil {
		return nil, false, err
	}
	s.mu.Lock()
	s.enabled[key] = setting.Enabled
	s.mu.Unlock()
	updatedBy := ""
	if setting.LastUpdatedBy != nil {
		updatedBy = setting.LastUpdatedBy.FullName
	}
	return &SettingResponse{
		PageKey: setting.PageKey, PageName: setting.PageName,
		RoutePath: setting.RoutePath, Category: setting.Category,
		Description: setting.Description, Enabled: setting.Enabled,
		LastUpdatedBy: updatedBy, LastUpdatedAt: setting.UpdatedAt,
	}, changed, nil
}

// Compile-time assurance that the model import remains part of this layer's
// contract when response mapping evolves.
var _ = models.PageSetting{}
