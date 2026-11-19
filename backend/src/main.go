package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"backend/src/config"
	"backend/src/routes"
)

func main() {
	if err := godotenv.Overload(".env"); err != nil {
		log.Println("No se pudo cargar .env:", err)
	}

	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Configuración inválida: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	poolConfig, err := pgxpool.ParseConfig(cfg.DBDSN)
	if err != nil {
		log.Fatalf("DSN inválido: %v", err)
	}

	// Con LIKE parametrizado, PostgreSQL cambia a un plan genérico tras 5
	// ejecuciones y deja de usar los índices trigram (no puede extraer los
	// trigramas del patrón). Forzamos planes personalizados.
	poolConfig.ConnConfig.RuntimeParams["plan_cache_mode"] = "force_custom_plan"

	pool, err := pgxpool.NewWithConfig(ctx, poolConfig)
	if err != nil {
		log.Fatalf("No se pudo crear el pool de conexiones: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		log.Fatalf("No se pudo conectar a PostgreSQL: %v", err)
	}

	handler, err := routes.New(pool, cfg)
	if err != nil {
		log.Fatalf("No se pudo configurar el router: %v", err)
	}

	srv := &http.Server{
		Addr:              ":" + cfg.ServerPort,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	shutdownCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		log.Printf("OSINT API escuchando en http://localhost:%s", cfg.ServerPort)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Error del servidor HTTP: %v", err)
		}
	}()

	<-shutdownCtx.Done()
	log.Println("Apagando servidor...")

	ctx, cancelShutdown := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancelShutdown()

	if err := srv.Shutdown(ctx); err != nil {
		log.Printf("Error al apagar el servidor: %v", err)
	}
}
