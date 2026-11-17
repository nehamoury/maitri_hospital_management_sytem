package utils

import (
	"os"
	"strings"

	"github.com/gin-gonic/gin"
)

// Cookie names for httpOnly access/refresh tokens. Separate namespaces for
// staff and portal so a stolen cookie never reaches the wrong surface.
const (
	StaffAccessCookie  = "ahms_access"
	StaffRefreshCookie = "ahms_refresh"
	PortalAccessCookie = "ahms_portal_access"
	PortalRefreshCookie = "ahms_portal_refresh"
)

func isCookieSecure() bool {
	v := os.Getenv("COOKIE_SECURE")
	if v == "" {
		v = os.Getenv("APP_ENV")
	}
	v = strings.ToLower(strings.TrimSpace(v))
	return v == "true" || v == "1" || v == "yes" || v == "production"
}

// SetAuthCookies writes the staff access/refresh cookies.
func SetAuthCookies(c *gin.Context, access, refresh string, accessTTL, refreshTTL int) {
	secure := isCookieSecure()
	c.SetCookie(StaffAccessCookie, access, accessTTL, "/", "", secure, true)
	c.SetCookie(StaffRefreshCookie, refresh, refreshTTL, "/", "", secure, true)
	c.Header("Cache-Control", "no-store, no-cache, must-revalidate")
}

// ClearAuthCookies blanks the staff access/refresh cookies.
func ClearAuthCookies(c *gin.Context) {
	secure := isCookieSecure()
	c.SetCookie(StaffAccessCookie, "", -1, "/", "", secure, true)
	c.SetCookie(StaffRefreshCookie, "", -1, "/", "", secure, true)
	c.Header("Cache-Control", "no-store, no-cache, must-revalidate")
}

// SetPortalAuthCookies writes the portal access/refresh cookies.
func SetPortalAuthCookies(c *gin.Context, access, refresh string, accessTTL, refreshTTL int) {
	secure := isCookieSecure()
	c.SetCookie(PortalAccessCookie, access, accessTTL, "/", "", secure, true)
	c.SetCookie(PortalRefreshCookie, refresh, refreshTTL, "/", "", secure, true)
	c.Header("Cache-Control", "no-store, no-cache, must-revalidate")
}

// ClearPortalAuthCookies blanks the portal access/refresh cookies.
func ClearPortalAuthCookies(c *gin.Context) {
	secure := isCookieSecure()
	c.SetCookie(PortalAccessCookie, "", -1, "/", "", secure, true)
	c.SetCookie(PortalRefreshCookie, "", -1, "/", "", secure, true)
	c.Header("Cache-Control", "no-store, no-cache, must-revalidate")
}
