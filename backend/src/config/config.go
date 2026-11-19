package config

import (
	"errors"
	"net"
	"net/url"
	"os"
	"strings"
)

// Config reúne los parámetros de conexión y del servidor HTTP.
type Config struct {
	DBDSN           string
	ServerPort      string
	ImageSource     string
	ImageRoot       string
	ImageSQLitePath string
	JWTSecret       string
}

// Load lee la configuración desde las variables de entorno.
func Load() (Config, error) {
	host := env("host", "localhost")
	port := env("port", "5432")
	username := env("username", "postgres")
	password := env("password", "")
	database := env("database", "osint")
	sslMode := env("sslmode", "disable")
	jwtSecret := env("jwt_secret", "")
	if len(jwtSecret) < 32 {
		return Config{}, errors.New("jwt_secret debe tener al menos 32 caracteres")
	}

	imageSource := strings.ToLower(env("image_source", "folders"))
	if imageSource == "url" {
		imageSource = "folders"
	}
	if imageSource != "folders" && imageSource != "sqlite" {
		return Config{}, errors.New("image_source debe ser folders o sqlite")
	}
	switch env("image_modos", "") {
	case "2":
		imageSource = "sqlite"
	case "", "1", "3":
		// El modo 3 antiguo usa la fuente local configurada.
	default:
		return Config{}, errors.New("image_modos debe ser 1 (fuente local) o 2 (SQLite)")
	}

	dsn := &url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(username, password),
		Host:   net.JoinHostPort(host, port),
		Path:   "/" + database,
	}
	query := dsn.Query()
	query.Set("sslmode", sslMode)
	dsn.RawQuery = query.Encode()

	return Config{
		DBDSN:           dsn.String(),
		ServerPort:      env("server_port", "8080"),
		ImageSource:     imageSource,
		ImageRoot:       env("image_root", `D:\cedulas`),
		ImageSQLitePath: env("image_sqlite_path", `D:\fotos_cedulas_blob.db`),
		JWTSecret:       jwtSecret,
	}, nil
}

func env(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}
