package pagesettings

import (
	"errors"
	"testing"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

type fakeRepository struct {
	settings map[string]models.PageSetting
	seedErr  error
}

func newFakeRepository() *fakeRepository {
	return &fakeRepository{settings: make(map[string]models.PageSetting)}
}

func (f *fakeRepository) Seed(definitions []Definition) error {
	if f.seedErr != nil {
		return f.seedErr
	}
	for _, definition := range definitions {
		if _, exists := f.settings[definition.Key]; exists {
			continue
		}
		f.settings[definition.Key] = models.PageSetting{
			PageKey: definition.Key, PageName: definition.Name,
			RoutePath: definition.RoutePath, Category: definition.Category,
			Description: definition.Description, Enabled: true,
		}
	}
	return nil
}

func (f *fakeRepository) List() ([]models.PageSetting, error) {
	out := make([]models.PageSetting, 0, len(f.settings))
	for _, setting := range f.settings {
		out = append(out, setting)
	}
	return out, nil
}

func (f *fakeRepository) UpdateEnabled(key string, enabled bool, userID uuid.UUID) (*models.PageSetting, bool, error) {
	setting, exists := f.settings[key]
	if !exists {
		return nil, false, ErrNotFound
	}
	changed := setting.Enabled != enabled
	setting.Enabled = enabled
	setting.LastUpdatedByUserID = &userID
	setting.UpdatedAt = time.Now()
	f.settings[key] = setting
	return &setting, changed, nil
}

func TestInitializeSeedsAllModulesEnabled(t *testing.T) {
	repo := newFakeRepository()
	service := NewService(repo)
	if err := service.Initialize(); err != nil {
		t.Fatalf("Initialize: %v", err)
	}
	if got := len(service.EnabledMap()); got != len(Definitions) {
		t.Fatalf("enabled map has %d entries, want %d", got, len(Definitions))
	}
	for _, definition := range Definitions {
		if !service.IsEnabled(definition.Key) {
			t.Fatalf("%s should start enabled", definition.Key)
		}
	}
}

func TestSetEnabledPersistsAndRefreshesCache(t *testing.T) {
	repo := newFakeRepository()
	service := NewService(repo)
	if err := service.Initialize(); err != nil {
		t.Fatal(err)
	}
	setting, changed, err := service.SetEnabled(PagePatients, false, uuid.New())
	if err != nil {
		t.Fatalf("SetEnabled: %v", err)
	}
	if !changed || setting.Enabled || service.IsEnabled(PagePatients) {
		t.Fatal("patient module should be changed and disabled in persisted response/cache")
	}
	if !service.IsEnabled(PageAppointments) {
		t.Fatal("unrelated module must remain enabled")
	}
}

func TestSetEnabledRejectsUnknownKey(t *testing.T) {
	repo := newFakeRepository()
	service := NewService(repo)
	if err := service.Initialize(); err != nil {
		t.Fatal(err)
	}
	_, _, err := service.SetEnabled("made_up_page", false, uuid.New())
	if !errors.Is(err, ErrInvalidPageKey) {
		t.Fatalf("got %v, want ErrInvalidPageKey", err)
	}
}

func TestInitializeFailsClosedWhenSeedFails(t *testing.T) {
	repo := newFakeRepository()
	repo.seedErr = errors.New("database unavailable")
	service := NewService(repo)
	if err := service.Initialize(); err == nil {
		t.Fatal("expected initialization error")
	}
	if service.IsEnabled(PagePatients) {
		t.Fatal("uninitialized service must fail closed")
	}
}
