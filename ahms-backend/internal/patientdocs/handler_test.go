package patientdocs

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/ahms/backend/internal/models"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func TestDeleteBlocksNurseAndReceptionist(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := &fakeRepo{}
	svc := NewService(repo)
	h := NewHandler(svc)

	patientID := uuid.New()
	doc, err := svc.Add(patientID, "slip.pdf", "/uploads/patient_docs/slip.pdf", "application/pdf", 100, "DOCTOR_SLIP", "", uuid.New())
	if err != nil {
		t.Fatalf("failed to seed doc: %v", err)
	}

	for _, role := range []string{models.RoleNurse, models.RoleReceptionist} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest(http.MethodDelete, "/patients/"+patientID.String()+"/documents/"+doc.ID.String(), nil)
		c.Params = gin.Params{
			{Key: "id", Value: patientID.String()},
			{Key: "documentId", Value: doc.ID.String()},
		}
		c.Set("role_name", role)

		h.Delete(c)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403 Forbidden for role %s, got %d", role, w.Code)
		}
	}

	// Verify authorized role (DOCTOR) can delete
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodDelete, "/patients/"+patientID.String()+"/documents/"+doc.ID.String(), nil)
	c.Params = gin.Params{
		{Key: "id", Value: patientID.String()},
		{Key: "documentId", Value: doc.ID.String()},
	}
	c.Set("role_name", models.RoleDoctor)

	h.Delete(c)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for DOCTOR delete, got %d (%s)", w.Code, w.Body.String())
	}
}
