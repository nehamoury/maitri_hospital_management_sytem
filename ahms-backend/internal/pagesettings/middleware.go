package pagesettings

import (
	"net/http"
	"strings"

	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
)

// Guard centralizes backend module enforcement. It is independent of RBAC:
// route permission middleware still runs after this availability check.
type Guard struct{ service *Service }

func NewGuard(service *Service) *Guard { return &Guard{service: service} }

// RequireAny allows a request when at least one supplied module is enabled.
// This supports genuinely shared read APIs without treating navigation hiding
// as a security boundary.
func (g *Guard) RequireAny(keys ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		for _, key := range keys {
			if g.service.IsEnabled(key) {
				c.Next()
				return
			}
		}
		utils.Fail(c, http.StatusForbidden, "module disabled: "+strings.Join(keys, ", "))
		c.Abort()
	}
}

// RequirePrimaryWithSharedReads requires primary for mutations. GET/HEAD
// requests may also proceed for one of the explicitly listed modules that
// depends on the same catalog (patients, doctors, departments, beds, etc.).
func (g *Guard) RequirePrimaryWithSharedReads(primary string, readDependencies ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		keys := []string{primary}
		if c.Request.Method == http.MethodGet || c.Request.Method == http.MethodHead {
			keys = append(keys, readDependencies...)
		}
		for _, key := range keys {
			if g.service.IsEnabled(key) {
				c.Next()
				return
			}
		}
		utils.Fail(c, http.StatusForbidden, "module disabled: "+primary)
		c.Abort()
	}
}
