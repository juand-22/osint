package controllers

import (
	"context"
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"backend/src/models"
	"backend/src/services"
	"backend/src/utils"
)

// RUCController expone la consulta de RUC contra el SRI.
type RUCController struct {
	ruc *services.RUCService
}

func NewRUCController(ruc *services.RUCService) *RUCController {
	return &RUCController{ruc: ruc}
}

// ByCedula indica si la persona tiene RUC en el SRI (cédula + "001").
func (c *RUCController) ByCedula(ctx *gin.Context) {
	cedula, ok := utils.NormalizeCedula(ctx.Param("cedula"))
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cédula inválida"})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 12*time.Second)
	defer cancel()

	ruc, exists, err := c.ruc.RUCPorCedula(requestCtx, cedula)
	if err != nil {
		log.Printf("Error consultando RUC %s en el SRI: %v", ruc, err)
		ctx.JSON(http.StatusBadGateway, gin.H{
			"error": "no se pudo consultar el RUC en el SRI",
		})
		return
	}

	ctx.JSON(http.StatusOK, models.RUCResponse{
		Cedula:   cedula,
		RUC:      ruc,
		TieneRUC: exists,
	})
}

func (c *RUCController) InfoByCedula(ctx *gin.Context) {
	cedula, ok := utils.NormalizeCedula(ctx.Param("cedula"))
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cédula inválida"})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 12*time.Second)
	defer cancel()

	info, err := c.ruc.InformacionPorCedula(requestCtx, cedula)
	if err != nil {
		log.Printf("Error consultando información del RUC %s en el SRI: %v", cedula+"001", err)
		ctx.JSON(http.StatusBadGateway, gin.H{
			"error": "no se pudo consultar la información del RUC en el SRI",
		})
		return
	}

	ctx.JSON(http.StatusOK, info)
}

func (c *RUCController) EstablishmentsByCedula(ctx *gin.Context) {
	cedula, ok := utils.NormalizeCedula(ctx.Param("cedula"))
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cédula inválida"})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 12*time.Second)
	defer cancel()

	establishments, err := c.ruc.EstablecimientosPorCedula(requestCtx, cedula)
	if err != nil {
		log.Printf("Error consultando establecimientos del RUC %s en el SRI: %v", cedula+"001", err)
		ctx.JSON(http.StatusBadGateway, gin.H{
			"error": "no se pudieron consultar los establecimientos del RUC en el SRI",
		})
		return
	}

	ctx.JSON(http.StatusOK, establishments)
}
