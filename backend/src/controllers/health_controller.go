package controllers

import (
	"context"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

// HealthController informa el estado de la API y de PostgreSQL.
type HealthController struct {
	db *pgxpool.Pool
}

func NewHealthController(db *pgxpool.Pool) *HealthController {
	return &HealthController{db: db}
}

// Check comprueba que la base de datos responda.
func (c *HealthController) Check(ctx *gin.Context) {
	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 3*time.Second)
	defer cancel()

	if err := c.db.Ping(requestCtx); err != nil {
		ctx.JSON(http.StatusServiceUnavailable, gin.H{
			"status": "error",
			"error":  "base de datos no disponible",
		})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"status": "ok"})
}
