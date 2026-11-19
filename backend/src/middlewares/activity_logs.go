package middlewares

import (
	"context"
	"log"
	"net"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ActivityLogs registra la acción HTTP sin guardar parámetros de búsqueda,
// que pueden contener datos personales.
func ActivityLogs(db *pgxpool.Pool) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()

		if !strings.HasPrefix(c.Request.URL.Path, "/api/") || c.Request.Method == "OPTIONS" {
			return
		}

		ip := net.ParseIP(c.ClientIP())
		if ip == nil {
			return
		}
		route := c.FullPath()
		if route == "" {
			route = "/api/unmatched"
		}
		action := c.Request.Method + " " + route
		userUUID := c.GetString("auth_uuid")
		username := c.GetString("auth_username")
		userAgent := c.Request.UserAgent()
		status := c.Writer.Status()

		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()

		var err error
		if userUUID == "" {
			_, err = db.Exec(ctx, `
				INSERT INTO anonymous_activity_logs (ip, action)
				VALUES ($1::inet, $2)
			`, ip.String(), action)
		} else {
			_, err = db.Exec(ctx, `
				INSERT INTO user_activity_logs (user_uuid, username, ip, action, method, route, status_code, user_agent)
				VALUES ($1, $2, $3::inet, $4, $5, $6, $7, $8)
			`, userUUID, username, ip.String(), action, c.Request.Method, route, status, userAgent)
		}
		if err != nil {
			log.Printf("No se pudo guardar el registro de actividad (%s): %v", action, err)
		}
	}
}
