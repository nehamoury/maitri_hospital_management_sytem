package pagesettings

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func initializedService(t *testing.T) *Service {
	t.Helper()
	service := NewService(newFakeRepository())
	if err := service.Initialize(); err != nil {
		t.Fatal(err)
	}
	return service
}

func TestGuardDisabledModuleRejectsDirectAPI(t *testing.T) {
	gin.SetMode(gin.TestMode)
	service := initializedService(t)
	if _, _, err := service.SetEnabled(PageBilling, false, uuid.New()); err != nil {
		t.Fatal(err)
	}
	router := gin.New()
	router.GET("/bills", NewGuard(service).RequireAny(PageBilling), func(c *gin.Context) { c.Status(http.StatusOK) })
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/bills", nil))
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("got %d, want 403", recorder.Code)
	}
}

func TestGuardSharedReadDoesNotEnableMutation(t *testing.T) {
	gin.SetMode(gin.TestMode)
	service := initializedService(t)
	if _, _, err := service.SetEnabled(PageDoctors, false, uuid.New()); err != nil {
		t.Fatal(err)
	}
	guard := NewGuard(service).RequirePrimaryWithSharedReads(PageDoctors, PageAppointments)
	router := gin.New()
	router.GET("/doctors", guard, func(c *gin.Context) { c.Status(http.StatusOK) })
	router.POST("/doctors", guard, func(c *gin.Context) { c.Status(http.StatusCreated) })

	read := httptest.NewRecorder()
	router.ServeHTTP(read, httptest.NewRequest(http.MethodGet, "/doctors", nil))
	if read.Code != http.StatusOK {
		t.Fatalf("shared GET got %d, want 200", read.Code)
	}
	write := httptest.NewRecorder()
	router.ServeHTTP(write, httptest.NewRequest(http.MethodPost, "/doctors", nil))
	if write.Code != http.StatusForbidden {
		t.Fatalf("disabled primary POST got %d, want 403", write.Code)
	}
}
