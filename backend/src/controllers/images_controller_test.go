package controllers

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/gin-gonic/gin"

	"backend/src/services"
)

func TestByCedulaServesImageFromFolders(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cedula := "1316170264"
	imageRoot := t.TempDir()
	expectedImage := []byte("image from folders")

	if err := os.WriteFile(filepath.Join(imageRoot, cedula+".jpg"), expectedImage, 0600); err != nil {
		t.Fatalf("WriteFile() local image error = %v", err)
	}
	imageService := services.NewImageService(nil, imageRoot, services.ImageSourceFolders, "")
	controller := NewImagesController(imageService)
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/cedulas/"+cedula+"/imagen", nil)
	ctx, _ := gin.CreateTestContext(recorder)
	ctx.Request = request
	ctx.Params = gin.Params{{Key: "cedula", Value: cedula}}

	controller.ByCedula(ctx)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %q", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	if !bytes.Equal(recorder.Body.Bytes(), expectedImage) {
		t.Errorf("body = %q, want local image %q", recorder.Body.Bytes(), expectedImage)
	}
	if got := recorder.Header().Get("Cache-Control"); got != "private, no-store" {
		t.Errorf("Cache-Control = %q, want %q", got, "private, no-store")
	}
}
