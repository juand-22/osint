package services

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"net/http"
	"os"
	"path/filepath"
	"testing"
)

func TestFetchLocalSearchesDirectoriesBeforeSQLite(t *testing.T) {
	firstDirectory := t.TempDir()
	secondDirectory := t.TempDir()
	cedula := "1316170264"
	firstImage := []byte("first directory image")
	secondImage := []byte("second directory image")

	if err := os.WriteFile(filepath.Join(firstDirectory, cedula+".jpg"), firstImage, 0600); err != nil {
		t.Fatalf("WriteFile() error = %v", err)
	}
	if err := os.WriteFile(filepath.Join(secondDirectory, cedula+".jpg"), secondImage, 0600); err != nil {
		t.Fatalf("WriteFile() error = %v", err)
	}

	service := &ImageService{
		imageDirectories: []string{firstDirectory, secondDirectory},
	}
	image, contentType, err := service.FetchLocal(context.Background(), cedula)
	if err != nil {
		t.Fatalf("FetchLocal() error = %v", err)
	}
	if !bytes.Equal(image, firstImage) {
		t.Errorf("image = %q, want %q", image, firstImage)
	}
	if contentType != http.DetectContentType(firstImage) {
		t.Errorf("content type = %q, want %q", contentType, http.DetectContentType(firstImage))
	}
}

func TestFetchLocalSkipsNullSQLiteValue(t *testing.T) {
	cedula := "1316170264"
	firstDatabase := filepath.Join(t.TempDir(), "first.db")
	secondDatabase := filepath.Join(t.TempDir(), "second.db")
	createImageDatabase(t, firstDatabase, cedula, nil)
	expectedImage := []byte{0xff, 0xd8, 0xff, 0xd9}
	createImageDatabase(t, secondDatabase, cedula, expectedImage)

	service := &ImageService{
		imageDirectories: []string{filepath.Join(t.TempDir(), "missing")},
		imageDatabases: []sqliteImageSource{
			{path: firstDatabase, name: "first"},
			{path: secondDatabase, name: "second"},
		},
	}
	image, contentType, err := service.FetchLocal(context.Background(), cedula)
	if err != nil {
		t.Fatalf("FetchLocal() error = %v", err)
	}
	if !bytes.Equal(image, expectedImage) {
		t.Errorf("image = %q, want %q", image, expectedImage)
	}
	if contentType != "image/jpeg" {
		t.Errorf("content type = %q, want image/jpeg", contentType)
	}
}

func TestFetchLocalDecodesBase64SQLiteValue(t *testing.T) {
	cedula := "1316170264"
	databasePath := filepath.Join(t.TempDir(), "base64.db")
	expectedImage := []byte{0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9}
	createBase64ImageDatabase(t, databasePath, cedula, expectedImage)

	service := &ImageService{
		imageDirectories: []string{filepath.Join(t.TempDir(), "missing")},
		imageDatabases: []sqliteImageSource{
			{path: databasePath, name: "base64"},
		},
	}
	image, contentType, err := service.FetchLocal(context.Background(), cedula)
	if err != nil {
		t.Fatalf("FetchLocal() error = %v", err)
	}
	if !bytes.Equal(image, expectedImage) {
		t.Errorf("image = %v, want decoded JPEG %v", image, expectedImage)
	}
	if contentType != "image/jpeg" {
		t.Errorf("content type = %q, want image/jpeg", contentType)
	}
}

func createImageDatabase(t *testing.T, path, cedula string, image []byte) {
	t.Helper()

	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatalf("sql.Open() error = %v", err)
	}
	defer db.Close()

	if _, err := db.Exec(`CREATE TABLE personas (cedula TEXT, valor BLOB)`); err != nil {
		t.Fatalf("CREATE TABLE error = %v", err)
	}
	if _, err := db.Exec(`INSERT INTO personas (cedula, valor) VALUES (?, ?)`, cedula, image); err != nil {
		t.Fatalf("INSERT error = %v", err)
	}
}

func createBase64ImageDatabase(t *testing.T, path, cedula string, image []byte) {
	t.Helper()

	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatalf("sql.Open() error = %v", err)
	}
	defer db.Close()

	if _, err := db.Exec(`CREATE TABLE personas (cedula TEXT, valor TEXT)`); err != nil {
		t.Fatalf("CREATE TABLE error = %v", err)
	}
	value := base64.StdEncoding.EncodeToString(image)
	if _, err := db.Exec(`INSERT INTO personas (cedula, valor) VALUES (?, ?)`, cedula, value); err != nil {
		t.Fatalf("INSERT error = %v", err)
	}
}
