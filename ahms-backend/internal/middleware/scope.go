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
//
// The role is read from the database (not from the JWT claims): permission
// checks do the same, and a promoted/demoted user must not keep the data
// scope of their old role until their token expires.
func DataScopeMiddleware(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userIDVal, exists := c.Get("user_id")
		if !exists {
			c.Next()
			return
		}
		userID, err := uuid.Parse(userIDVal.(string))
		if err != nil {
			utils.Fail(c, http.StatusForbidden, "invalid session identity")
			c.Abort()
			return
		}

		var user models.User
		if err := db.Preload("Role").First(&user, "id = ?", userID).Error; err != nil || !user.IsActive {
			utils.Fail(c, http.StatusForbidden, "account is not active")
			c.Abort()
			return
		}
		roleName := user.Role.Name
		// Make the authoritative role visible to handlers and later
		// middleware as well (JWT claims may be stale after a role change).
		c.Set("role_name", roleName)

		scope := &models.DataScope{Role: roleName}

		if roleName == models.RoleDoctor || roleName == "PANCHAKARMA_DOCTOR" {
			// Fail closed: a doctor who cannot be resolved to an active
			// doctors row must not guess-list patient data.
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
