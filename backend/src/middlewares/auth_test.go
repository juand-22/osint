package middlewares

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"

	"backend/src/models"
	"backend/src/services"
)

func TestRequireAuth(t *testing.T) {
	gin.SetMode(gin.TestMode)
	secret := "test-secret-with-at-least-32-characters"
	authService := services.NewAuthService(nil, secret)

	router := gin.New()
	router.GET("/protected", RequireAuth(authService), func(c *gin.Context) {
		c.Status(http.StatusNoContent)
	})

	t.Run("rejects a request without a token", func(t *testing.T) {
		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(http.MethodGet, "/protected", nil)
		router.ServeHTTP(recorder, request)

		if recorder.Code != http.StatusUnauthorized {
			t.Errorf("status = %d, want %d", recorder.Code, http.StatusUnauthorized)
		}
	})

	t.Run("accepts a valid token", func(t *testing.T) {
		token, _, err := authService.IssueToken(models.LoginUser{
			UUID:     "test-user-uuid",
			Username: "tester",
		})
		if err != nil {
			t.Fatalf("IssueToken() error = %v", err)
		}

		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(http.MethodGet, "/protected", nil)
		request.Header.Set("Authorization", "Bearer "+token)
		router.ServeHTTP(recorder, request)

		if recorder.Code != http.StatusNoContent {
			t.Errorf("status = %d, want %d", recorder.Code, http.StatusNoContent)
		}
	})

	t.Run("rejects a tampered token", func(t *testing.T) {
		token, _, err := authService.IssueToken(models.LoginUser{UUID: "uuid", Username: "tester"})
		if err != nil {
			t.Fatalf("IssueToken() error = %v", err)
		}

		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(http.MethodGet, "/protected", nil)
		request.Header.Set("Authorization", "Bearer "+token+"x")
		router.ServeHTTP(recorder, request)

		if recorder.Code != http.StatusUnauthorized {
			t.Errorf("status = %d, want %d", recorder.Code, http.StatusUnauthorized)
		}
	})
}
