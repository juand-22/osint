package services

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"backend/src/models"
)

// EstudiantesService consulta registros escolares y los catálogos relacionados.
type EstudiantesService struct {
	db *pgxpool.Pool
}

func NewEstudiantesService(db *pgxpool.Pool) *EstudiantesService {
	return &EstudiantesService{db: db}
}

func (s *EstudiantesService) ByIdentificacion(ctx context.Context, identificacion string) ([]models.EstudianteInfo, error) {
	rows, err := s.db.Query(ctx, `
		SELECT
			COALESCE(e."estIdentificacion"::text, ''),
			COALESCE(est."insInstitucion_inDescripcion", ''),
			COALESCE(est."insestCodigo"::text, ''),
			COALESCE(g."graDescripcion", ''),
			COALESCE(p."nombreParalelo", ''),
			COALESCE(e."curparCodigo"::text, '')
		FROM estudiantes e
		LEFT JOIN establecimientos est ON est."insestCodigo" = e."insestCodigo"
		LEFT JOIN cursos c ON c."curCodigo" = e."curCodigo"
		LEFT JOIN grados g ON g."graCodigo" = c."graCodigo"
		LEFT JOIN paralelos p ON p."curparCodigo" = e."curparCodigo"
		WHERE e."estIdentificacion"::text = $1
		ORDER BY e."insestCodigo", e."curCodigo", e."curparCodigo", e."matCodigo"`, identificacion)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	results := make([]models.EstudianteInfo, 0)
	for rows.Next() {
		var item models.EstudianteInfo
		if err := rows.Scan(
			&item.Identificacion, &item.Institucion, &item.InsestCodigo,
			&item.Anio, &item.NombreParalelo, &item.CurparCodigo,
		); err != nil {
			return nil, err
		}
		results = append(results, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return results, nil
}

func (s *EstudiantesService) EstudiantesByParalelo(ctx context.Context, codigo string) ([]models.EstudianteParalelo, error) {
	// PostgreSQL infiere el tipo del parámetro a partir de la columna sin convertirla.
	rows, err := s.db.Query(ctx, `
		SELECT DISTINCT BTRIM("estIdentificacion"::text), COALESCE(BTRIM("estNombres"::text), '')
		FROM estudiantes
		WHERE "curparCodigo" = $1
		  AND "estIdentificacion" IS NOT NULL
		  AND BTRIM("estIdentificacion"::text) <> ''
		ORDER BY 2, 1`, pgx.QueryExecModeExec, codigo)
	if err != nil {
		return nil, err
	}

	return pgx.AppendRows([]models.EstudianteParalelo{}, rows, pgx.RowToStructByPos[models.EstudianteParalelo])
}
