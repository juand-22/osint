package middlewares

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"backend/src/services"
)

// RequireAuth exige un Bearer token válido en las rutas protegidas.
func RequireAuth(authService *services.AuthService) gin.HandlerFunc {
	return func(c *gin.Context) {
		parts := strings.Fields(c.GetHeader("Authorization"))
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			abortUnauthorized(c)
			return
		}

		uuid, username, err := authService.ValidateToken(parts[1])
		if err != nil {
			abortUnauthorized(c)
			return
		}

		c.Set("auth_uuid", uuid)
		c.Set("auth_username", username)
		c.Next()
	}
}

func abortUnauthorized(c *gin.Context) {
	c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
		"error": "autenticación requerida",
	})
}
