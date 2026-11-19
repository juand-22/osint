package controllers

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"

	"backend/src/models"
	"backend/src/services"
	"backend/src/utils"
)

const (
	defaultPageSize = 50
	maxPageSize     = 200
)

// PersonasController expone la búsqueda paginada.
type PersonasController struct {
	personas *services.PersonasService
}

func NewPersonasController(personas *services.PersonasService) *PersonasController {
	return &PersonasController{personas: personas}
}

// List devuelve una página de personas según los filtros de la query string.
func (c *PersonasController) List(ctx *gin.Context) {
	filters := models.PersonasFilters{
		Cedula:    ctx.Query("cedula"),
		Provincia: utils.ParseProvincia(ctx.Query("provincia")),
		Nombre:    ctx.Query("nombre"),
		Edad:      ctx.Query("edad"),
		Page:      parsePage(ctx.Query("page")),
		PageSize:  parsePageSize(ctx.Query("page_size")),
	}

	if filters.Edad != "" {
		if _, ok := utils.ParseAgeRange(filters.Edad, time.Now()); !ok {
			ctx.JSON(http.StatusBadRequest, gin.H{
				"error": "edad inválida: use una edad exacta (20) o un rango (17-20)",
			})
			return
		}
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 20*time.Second)
	defer cancel()

	response, err := c.personas.Search(requestCtx, filters)
	if err != nil {
		log.Printf("Error consultando personas: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{
			"error": "no se pudo consultar la base de datos",
		})
		return
	}

	ctx.JSON(http.StatusOK, response)
}

// ByCedula devuelve la ficha local de una persona por cédula exacta.
func (c *PersonasController) ByCedula(ctx *gin.Context) {
	cedula, ok := utils.NormalizeCedula(ctx.Param("cedula"))
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cédula inválida"})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	persona, err := c.personas.ByCedula(requestCtx, cedula)
	if errors.Is(err, pgx.ErrNoRows) {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "no se encontraron datos para la cédula"})
		return
	}
	if err != nil {
		log.Printf("Error consultando ficha para cédula %s: %v", cedula, err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "no se pudo consultar la ficha"})
		return
	}

	ctx.JSON(http.StatusOK, persona)
}

// VistaPreviaPorCedula devuelve los datos adicionales de la ficha rápida.
func (c *PersonasController) VistaPreviaPorCedula(ctx *gin.Context) {
	cedula, ok := utils.NormalizeCedula(ctx.Param("cedula"))
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cédula inválida"})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	persona, err := c.personas.VistaPreviaPorCedula(requestCtx, cedula)
	if errors.Is(err, pgx.ErrNoRows) {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "no se encontró la ficha"})
		return
	}
	if err != nil {
		log.Printf("Error consultando vista previa de persona: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "no se pudo consultar la ficha"})
		return
	}

	ctx.JSON(http.StatusOK, persona)
}

// FamiliaPorCedula devuelve los datos básicos de hermanos e hijos por cédula.
func (c *PersonasController) FamiliaPorCedula(ctx *gin.Context) {
	cedula, ok := utils.NormalizeCedula(ctx.Param("cedula"))
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cédula inválida"})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 15*time.Second)
	defer cancel()

	family, err := c.personas.FamiliaPorCedula(requestCtx, cedula)
	if errors.Is(err, pgx.ErrNoRows) {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "no se encontró la ficha"})
		return
	}
	if err != nil {
		log.Printf("Error consultando familiares: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "no se pudo consultar la familia"})
		return
	}

	ctx.JSON(http.StatusOK, family)
}

func parsePage(value string) int {
	page, err := strconv.Atoi(value)
	if err != nil || page < 1 {
		return 1
	}
	return page
}

func parsePageSize(value string) int {
	pageSize, err := strconv.Atoi(value)
	if err != nil || pageSize < 1 {
		return defaultPageSize
	}
	if pageSize > maxPageSize {
		return maxPageSize
	}
	return pageSize
}
