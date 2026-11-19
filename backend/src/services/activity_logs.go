package services

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

// EnsureActivityLogsSchema crea los registros separados para actividad
// anónima y actividad vinculada a cuentas.
func EnsureActivityLogsSchema(ctx context.Context, db *pgxpool.Pool) error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS anonymous_activity_logs (
			id bigserial PRIMARY KEY,
			ip inet NOT NULL,
			action text NOT NULL,
			created_at timestamptz NOT NULL DEFAULT now()
		)`,
		`CREATE TABLE IF NOT EXISTS user_activity_logs (
			id bigserial PRIMARY KEY,
			user_uuid text NOT NULL,
			username text NOT NULL,
			ip inet NOT NULL,
			action text NOT NULL,
			method text NOT NULL,
			route text NOT NULL,
			status_code smallint NOT NULL,
			user_agent text NOT NULL DEFAULT '',
			created_at timestamptz NOT NULL DEFAULT now()
		)`,
		`CREATE INDEX IF NOT EXISTS anonymous_activity_logs_created_at_idx ON anonymous_activity_logs (created_at DESC)`,
		`CREATE INDEX IF NOT EXISTS user_activity_logs_user_created_at_idx ON user_activity_logs (user_uuid, created_at DESC)`,
	}
	for _, statement := range statements {
		if _, err := db.Exec(ctx, statement); err != nil {
			return err
		}
	}
	return nil
}
