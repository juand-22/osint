package config

import (
	"strings"
	"testing"
)

func TestLoadImageSource(t *testing.T) {
	t.Setenv("jwt_secret", strings.Repeat("x", 32))
	t.Setenv("image_modos", "")

	for _, test := range []struct {
		name  string
		value string
		want  string
	}{
		{name: "default uses folders", value: "", want: "folders"},
		{name: "folders mode", value: "folders", want: "folders"},
		{name: "legacy URL uses folders", value: "URL", want: "folders"},
		{name: "SQLite mode", value: "SQLITE", want: "sqlite"},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Setenv("image_source", test.value)
			cfg, err := Load()
			if err != nil {
				t.Fatalf("Load() error = %v", err)
			}
			if cfg.ImageSource != test.want {
				t.Errorf("ImageSource = %q, want %q", cfg.ImageSource, test.want)
			}
		})
	}

	t.Run("legacy SQLite mode takes precedence", func(t *testing.T) {
		t.Setenv("image_source", "folders")
		t.Setenv("image_modos", "2")
		cfg, err := Load()
		if err != nil || cfg.ImageSource != "sqlite" {
			t.Fatalf("Load() image source = %q, error = %v, want sqlite", cfg.ImageSource, err)
		}
	})

	t.Run("legacy mode 3 uses the configured local source", func(t *testing.T) {
		t.Setenv("image_source", "folders")
		t.Setenv("image_modos", "3")
		cfg, err := Load()
		if err != nil || cfg.ImageSource != "folders" {
			t.Fatalf("Load() image source = %q, error = %v, want folders", cfg.ImageSource, err)
		}
	})

	t.Run("rejects unsupported mode", func(t *testing.T) {
		t.Setenv("image_source", "database")
		if _, err := Load(); err == nil {
			t.Fatal("Load() error = nil, want unsupported image_source error")
		}
	})
}
