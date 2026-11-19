package controllers

import (
	"errors"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"

	"backend/src/services"
)

// AuthController consulta el perfil de sesiones ya emitidas.
type AuthController struct {
	auth *services.AuthService
}

func NewAuthController(auth *services.AuthService) *AuthController {
	return &AuthController{auth: auth}
}

// Profile devuelve los datos básicos del usuario autenticado.
func (c *AuthController) Profile(ctx *gin.Context) {
	user, err := c.auth.GetProfile(ctx.Request.Context(), ctx.GetString("auth_uuid"))
	if errors.Is(err, services.ErrProfileNotFound) {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "usuario no encontrado"})
		return
	}
	if err != nil {
		log.Printf("Error consultando perfil de usuario: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "no se pudo cargar el perfil"})
		return
	}

	ctx.JSON(http.StatusOK, user)
}
