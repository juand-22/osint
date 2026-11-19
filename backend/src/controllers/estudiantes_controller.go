package controllers

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"backend/src/services"
)

// EstudiantesController expone la consulta de matrículas por identificación.
type EstudiantesController struct {
	estudiantes *services.EstudiantesService
}

func NewEstudiantesController(estudiantes *services.EstudiantesService) *EstudiantesController {
	return &EstudiantesController{estudiantes: estudiantes}
}

func (c *EstudiantesController) ByIdentificacion(ctx *gin.Context) {
	identificacion := strings.TrimSpace(ctx.Param("identificacion"))
	if identificacion == "" || len(identificacion) > 64 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "identificación inválida"})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	results, err := c.estudiantes.ByIdentificacion(requestCtx, identificacion)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "no se pudo consultar al estudiante"})
		return
	}
	if len(results) == 0 {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "no se encontraron estudiantes para la identificación"})
		return
	}
	ctx.JSON(http.StatusOK, results)
}

func (c *EstudiantesController) ByParalelo(ctx *gin.Context) {
	ctx.Header("Cache-Control", "private, no-store")
	codigo := strings.TrimSpace(ctx.Param("curparCodigo"))
	if codigo == "" || len(codigo) > 64 || strings.ContainsFunc(codigo, func(r rune) bool {
		return r < '0' || r > '9'
	}) {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "código de paralelo inválido"})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	estudiantes, err := c.estudiantes.EstudiantesByParalelo(requestCtx, codigo)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "no se pudieron consultar los estudiantes del paralelo"})
		return
	}
	ctx.JSON(http.StatusOK, estudiantes)
}
