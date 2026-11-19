package main

import (
	"context"
	"fmt"
	"log"
	"net"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"backend/src/utils"
)

// Ejecuta backend/sql/indexes.sql usando las credenciales del .env.
// Uso: go run ./src/tools/indexes
func main() {
	_ = godotenv.Overload(".env")
	dsn := &url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(os.Getenv("username"), os.Getenv("password")),
		Host:   net.JoinHostPort(os.Getenv("host"), os.Getenv("port")),
		Path:   "/" + os.Getenv("database"),
	}
	query := dsn.Query()
	query.Set("sslmode", env("sslmode", "disable"))
	dsn.RawQuery = query.Encode()

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Hour)
	defer cancel()

	pool, err := pgxpool.New(ctx, dsn.String())
	if err != nil {
		log.Fatal(err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		log.Fatalf("No se pudo conectar a PostgreSQL: %v", err)
	}

	content, err := os.ReadFile("sql/indexes.sql")
	if err != nil {
		log.Fatal(err)
	}

	lines := strings.Split(string(content), "\n")
	cleaned := make([]string, 0, len(lines))
	for _, line := range lines {
		if strings.HasPrefix(strings.TrimSpace(line), "--") {
			continue
		}
		cleaned = append(cleaned, line)
	}

	for _, statement := range strings.Split(strings.Join(cleaned, "\n"), ";") {
		statement = strings.TrimSpace(statement)
		if statement == "" {
			continue
		}

		start := time.Now()
		fmt.Println("Ejecutando:", firstLine(statement))
		if _, err := pool.Exec(ctx, statement); err != nil {
			log.Fatal(err)
		}
		fmt.Printf("  listo en %.1f s\n", time.Since(start).Seconds())
	}

	if err := rebuildCompactName(ctx, pool); err != nil {
		log.Fatal(err)
	}

	fmt.Println("Índices creados y estadísticas actualizadas.")
}

// rebuildCompactName reconstruye la tabla compacta que usan las búsquedas por
// nombre y edad (id, nombre normalizado, cédula y fecha de nacimiento). Evita
// que el recheck del GIN lea el heap completo de personas, que no cabe en
// caché.
func rebuildCompactName(ctx context.Context, pool *pgxpool.Pool) error {
	normalized := utils.NormalizedSQL("COALESCE(nombre, '')")

	// El meta se vacía primero: mientras dure la reconstrucción la API detecta
	// que la tabla no está sincronizada y usa personas, en lugar de leer datos
	// a medias.
	statements := []string{
		`CREATE TABLE IF NOT EXISTS personas_nombre_meta (max_id bigint, filas bigint)`,
		`TRUNCATE personas_nombre_meta`,
		`ALTER TABLE personas_nombre_meta
		 ADD COLUMN IF NOT EXISTS fecha_normalizada boolean NOT NULL DEFAULT false`,
		`CREATE TABLE IF NOT EXISTS personas_nombre (
			id               bigint NOT NULL,
			nombre_norm      text   NOT NULL,
			cedula           text   NOT NULL,
			fecha_nacimiento text   NOT NULL DEFAULT ''
		)`,
		// Instalaciones anteriores no tienen la fecha: se agrega sin reescribir.
		`ALTER TABLE personas_nombre
		 ADD COLUMN IF NOT EXISTS fecha_nacimiento text NOT NULL DEFAULT ''`,
		`DROP INDEX IF EXISTS personas_nombre_trgm`,
		`DROP INDEX IF EXISTS personas_nombre_id`,
		`DROP INDEX IF EXISTS personas_nombre_fecha_id`,
		`TRUNCATE personas_nombre`,
		`SET work_mem = '1024MB'`,
		fmt.Sprintf(
			`INSERT INTO personas_nombre (id, nombre_norm, cedula, fecha_nacimiento)
				 SELECT id, %s, COALESCE(cedula::text, ''),
				        CASE
				          WHEN length(btrim(COALESCE(fecha_nacimiento, ''))) = 10
				           AND substr(btrim(COALESCE(fecha_nacimiento, '')), 5, 1) = '-' THEN
				            substr(btrim(COALESCE(fecha_nacimiento, '')), 1, 10)
				          WHEN length(btrim(COALESCE(fecha_nacimiento, ''))) = 10
				           AND substr(btrim(COALESCE(fecha_nacimiento, '')), 3, 1) = '/'
				           AND substr(btrim(COALESCE(fecha_nacimiento, '')), 6, 1) = '/' THEN
				            substr(btrim(COALESCE(fecha_nacimiento, '')), 7, 4) || '-' ||
				            substr(btrim(COALESCE(fecha_nacimiento, '')), 4, 2) || '-' ||
				            substr(btrim(COALESCE(fecha_nacimiento, '')), 1, 2)
				          ELSE ''
				        END
			 FROM personas
			 ORDER BY id`,
			normalized,
		),
		`CREATE INDEX personas_nombre_trgm
		 ON personas_nombre USING gin (nombre_norm gin_trgm_ops)`,
		// La tabla se inserta ordenada por id, así que este índice permite
		// recorrerla hacia atrás y detenerse en las primeras coincidencias sin
		// leer todas las páginas que devuelve el GIN.
		`CREATE INDEX personas_nombre_id
		 ON personas_nombre USING btree (id)`,
		// Índice de fechas: los conteos por edad leen solo el tramo de fechas
		// pedido (una edad poco frecuente son unas pocas entradas) en lugar de
		// recorrer la tabla completa.
		`CREATE INDEX personas_nombre_fecha_id
		 ON personas_nombre USING btree (fecha_nacimiento, id)`,
		`ANALYZE personas_nombre`,
		`INSERT INTO personas_nombre_meta (max_id, filas, fecha_normalizada)
		 SELECT max(id),
		        GREATEST((SELECT reltuples FROM pg_class WHERE oid = 'public.personas_nombre'::regclass), 0)::bigint,
		        true
		 FROM personas`,
	}

	conn, err := pool.Acquire(ctx)
	if err != nil {
		return err
	}
	defer conn.Release()

	for _, statement := range statements {
		start := time.Now()
		fmt.Println("Ejecutando:", firstLine(statement))
		if _, err := conn.Exec(ctx, statement); err != nil {
			return err
		}
		fmt.Printf("  listo en %.1f s\n", time.Since(start).Seconds())
	}

	return nil
}

func env(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func firstLine(statement string) string {
	for _, line := range strings.Split(statement, "\n") {
		line = strings.TrimSpace(line)
		if line != "" {
			if len(line) > 90 {
				return line[:90] + "..."
			}
			return line
		}
	}
	return ""
}
