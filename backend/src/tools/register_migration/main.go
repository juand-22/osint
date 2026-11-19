package main

import (
	"context"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"backend/src/config"
	"backend/src/services"
)

func main() {
	if err := godotenv.Overload(".env"); err != nil {
		log.Println("No se pudo cargar .env:", err)
	}

	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Configuración inválida: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	pool, err := pgxpool.New(ctx, cfg.DBDSN)
	if err != nil {
		log.Fatalf("No se pudo crear el pool de conexiones: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		log.Fatalf("No se pudo conectar a PostgreSQL: %v", err)
	}

	if err := services.EnsureRegistrationSchema(ctx, pool); err != nil {
		log.Fatalf("No se pudo preparar el esquema de registro: %v", err)
	}

	var uuidColumnType string
	err = pool.QueryRow(ctx, `
		SELECT data_type
		FROM information_schema.columns
		WHERE table_schema = current_schema()
		  AND table_name = 'users'
		  AND column_name = 'uuid'
	`).Scan(&uuidColumnType)
	if err != nil {
		log.Fatalf("No se pudo verificar users.uuid: %v", err)
	}

	log.Printf("Esquema de registro aplicado y verificado (users.uuid: %s).", uuidColumnType)
}
