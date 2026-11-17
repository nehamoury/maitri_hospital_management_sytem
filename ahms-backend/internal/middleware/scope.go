package middleware

import (
	"net/http"

	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// DataScopeMiddleware resolves contextual authorization constraints like
// DoctorID for the logged-in user and injects a models.DataScope into
// the Gin context. This ensures the database is queried only once per request.
func DataScopeMiddleware(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		roleNameVal, exists := c.Get("role_name")
		if !exists {
			c.Next()
			return
		}

		roleName := roleNameVal.(string)
		scope := &models.DataScope{
			Role: roleName,
		}

		if roleName == models.RoleDoctor || roleName == "PANCHAKARMA_DOCTOR" {
			// Fail closed: a doctor who cannot be resolved to an active
			// doctors row must not guess-list patient data.
			userIDVal, exists := c.Get("user_id")
			if !exists {
				utils.Fail(c, http.StatusForbidden, "doctor identity missing from session")
				c.Abort()
				return
			}
			userID, err := uuid.Parse(userIDVal.(string))
			if err != nil {
				utils.Fail(c, http.StatusForbidden, "doctor identity invalid")
				c.Abort()
				return
			}

			var docIDStr string
			// Scan into a string first: postgres returns the uuid column as
			// text, and scanning straight into uuid.UUID fails.
			err = db.Table("doctors").
				Where("user_id = ? AND deleted_at IS NULL", userID).
				Select("id").
				Scan(&docIDStr).Error
			if err != nil {
				utils.Fail(c, http.StatusForbidden, "failed to resolve doctor profile")
				c.Abort()
				return
			}
			if docIDStr == "" {
				utils.Fail(c, http.StatusForbidden, "no active doctor profile for this account")
				c.Abort()
				return
			}
			docID, perr := uuid.Parse(docIDStr)
			if perr != nil {
				utils.Fail(c, http.StatusForbidden, "invalid doctor profile")
				c.Abort()
				return
			}
			scope.DoctorID = &docID
		}

		c.Set("data_scope", scope)
		c.Next()
	}
}
