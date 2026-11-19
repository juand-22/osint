package controllers

import (
	"context"
	"errors"
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"backend/src/services"
	"backend/src/utils"
)

// ImagesController sirve las imágenes desde la fuente configurada.
type ImagesController struct {
	images *services.ImageService
}

func NewImagesController(images *services.ImageService) *ImagesController {
	return &ImagesController{images: images}
}

// ByPersonaCedula sirve la imagen registrada para la cédula de una persona.
func (c *ImagesController) ByPersonaCedula(ctx *gin.Context) {
	cedula, ok := utils.NormalizeCedula(ctx.Param("cedula"))
	if !ok {
		ctx.Status(http.StatusNotFound)
		return
	}

	if c.images.ImageSource() == services.ImageSourceSQLite {
		c.serveByCedula(ctx, cedula)
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 5*time.Second)
	defer cancel()

	imagePath, err := c.images.LocalPathByCedula(requestCtx, cedula)
	if errors.Is(err, services.ErrImageNotFound) {
		ctx.Status(http.StatusNotFound)
		return
	}
	if err != nil {
		log.Printf("Error consultando la imagen registrada de una persona: %v", err)
		ctx.String(http.StatusInternalServerError, "error consultando la imagen")
		return
	}

	if !services.ServeFile(ctx.Writer, ctx.Request, imagePath) {
		ctx.Status(http.StatusNotFound)
	}
}

// ByCedula sirve la imagen desde la fuente configurada en image_source.
func (c *ImagesController) ByCedula(ctx *gin.Context) {
	c.serveByCedula(ctx, ctx.Param("cedula"))
}

func (c *ImagesController) serveByCedula(ctx *gin.Context, cedula string) {
	if !utils.Cedula(cedula) {
		ctx.JSON(http.StatusBadRequest, gin.H{
			"error": "cédula inválida",
		})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	fetch := c.images.FetchLocal
	if c.images.ImageSource() == services.ImageSourceSQLite {
		fetch = c.images.FetchSQLite
	}

	image, contentType, err := fetch(requestCtx, cedula)
	if errors.Is(err, services.ErrImageNotFound) {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "imagen no encontrada"})
		return
	}
	if err != nil {
		log.Printf("Error consultando fuentes locales para %s: %v", cedula, err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "no se pudieron consultar las fuentes locales de imágenes"})
		return
	}

	ctx.Header("Cache-Control", "private, no-store")
	ctx.Data(http.StatusOK, contentType, image)
}
