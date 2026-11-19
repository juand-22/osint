package controllers

import (
	"context"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"backend/src/models"
	"backend/src/utils"
)

type EstablecimientosController struct {
	db     *pgxpool.Pool
	images *ImagesController
}

func NewEstablecimientosController(db *pgxpool.Pool, images *ImagesController) *EstablecimientosController {
	return &EstablecimientosController{db: db, images: images}
}

type establecimiento struct {
	Codigo              string `json:"codigo"`
	Nombre              string `json:"nombre"`
	EstudiantesActuales int64  `json:"estudiantesActuales"`
	Docentes            int64  `json:"docentes"`
}

const codigoAnioLectivoActual = 45

type anioLectivo struct {
	Codigo string `json:"codigo"`
	Inicio string `json:"inicio"`
	Fin    string `json:"fin"`
}

type detalleEstablecimiento struct {
	Nombre    string `json:"nombre"`
	AMIE      string `json:"amie"`
	Tipo      string `json:"tipo"`
	Direccion string `json:"direccion"`
}

type cursoEstablecimiento struct {
	Grado     string     `json:"grado"`
	Paralelos []paralelo `json:"paralelos"`
}

type paralelo struct {
	Codigo      string `json:"codigo"`
	Nombre      string `json:"nombre"`
	Estudiantes int64  `json:"estudiantes"`
}

func (c *EstablecimientosController) Buscar(ctx *gin.Context) {
	nombre := strings.Join(strings.Fields(ctx.Query("nombre")), " ")
	if nombre == "" || utf8.RuneCountInString(nombre) > 120 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Escribe un nombre de hasta 120 caracteres."})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	expression := utils.NormalizedSQL(`COALESCE("insInstitucion_inDescripcion", '')`)
	rows, err := c.db.Query(requestCtx, `
		WITH encontrados AS (
			SELECT "insestCodigo", "regCodigo", BTRIM("insInstitucion_inDescripcion") AS nombre,
				COALESCE(NULLIF(BTRIM(codigo_amie), ''), NULLIF(BTRIM("insInstitucion_insAmie"), '')) AS amie
			FROM establecimientos
			WHERE `+expression+` LIKE $1 AND "insestCodigo" IS NOT NULL
			ORDER BY nombre, "insestCodigo"::text
			LIMIT 51
		), docentes_por_amie AS (
			SELECT d."codAmie", COUNT(*) AS total
			FROM docentes d
			JOIN (SELECT DISTINCT amie FROM encontrados WHERE amie IS NOT NULL) e ON e.amie = d."codAmie"
			GROUP BY d."codAmie"
		)
		SELECT e."insestCodigo"::text, e.nombre, (
			SELECT COALESCE(SUM((
				SELECT COUNT(*)
				FROM estudiantes s
				WHERE s."reanleCodigo" = ciclo."reanleCodigo"
				  AND s."insestCodigo" = e."insestCodigo"
			)), 0)::bigint
			FROM (
				SELECT DISTINCT r."reanleCodigo"::bigint
				FROM regimen r
				WHERE r."regCodigo" = e."regCodigo"
				  AND r."anilecCodigo" = $2
			) ciclo
		), COALESCE(d.total, 0)
		FROM encontrados e
		LEFT JOIN docentes_por_amie d ON d."codAmie" = e.amie
		ORDER BY 2, 1`, utils.LikePattern(nombre), codigoAnioLectivoActual)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudieron buscar las unidades educativas."})
		return
	}

	results, err := pgx.AppendRows([]establecimiento{}, rows, pgx.RowToStructByPos[establecimiento])
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudieron buscar las unidades educativas."})
		return
	}
	more := len(results) > 50
	if more {
		results = results[:50]
	}
	ctx.JSON(http.StatusOK, gin.H{"resultados": results, "hayMas": more})
}

func (c *EstablecimientosController) Anios(ctx *gin.Context) {
	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	rows, err := c.db.Query(requestCtx, `
		SELECT "anilecCodigo"::text, "anilecAnioInicio"::text, "anilecAnioFin"::text
		FROM anio
		WHERE "anilecCodigo" IS NOT NULL
		  AND "anilecAnioInicio" IS NOT NULL
		  AND "anilecAnioFin" IS NOT NULL
		ORDER BY "anilecAnioInicio", "anilecAnioFin", "anilecCodigo"`)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudieron cargar los años lectivos."})
		return
	}

	results, err := pgx.AppendRows([]anioLectivo{}, rows, pgx.RowToStructByPos[anioLectivo])
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudieron cargar los años lectivos."})
		return
	}
	ctx.JSON(http.StatusOK, results)
}

func (c *EstablecimientosController) Detalle(ctx *gin.Context) {
	codigo, err := strconv.ParseInt(ctx.Param("codigo"), 10, 64)
	if err != nil || codigo <= 0 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Código de establecimiento inválido."})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	var detalle detalleEstablecimiento
	err = c.db.QueryRow(requestCtx, `
		SELECT
			COALESCE(NULLIF(BTRIM("insInstitucion_inDescripcion"), ''), 'Unidad educativa'),
			COALESCE(NULLIF(BTRIM(codigo_amie), ''), NULLIF(BTRIM("insInstitucion_insAmie"), ''), ''),
			COALESCE(NULLIF(BTRIM("insTipoEstablecimiento_tipEstDescripcion"), ''), BTRIM("nombreTipo"), ''),
			COALESCE(NULLIF(BTRIM("insestDireccion"), ''), BTRIM("insInstitucion_insDireccion"), '')
		FROM establecimientos
		WHERE "insestCodigo" = $1
		LIMIT 1`, codigo).Scan(&detalle.Nombre, &detalle.AMIE, &detalle.Tipo, &detalle.Direccion)
	switch err {
	case nil:
		ctx.JSON(http.StatusOK, detalle)
	case pgx.ErrNoRows:
		ctx.JSON(http.StatusNotFound, gin.H{"error": "No se encontró la unidad educativa."})
	default:
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudo cargar la unidad educativa."})
	}
}

func (c *EstablecimientosController) CuposPorCedula(ctx *gin.Context) {
	cedula, ok := utils.NormalizeCedula(ctx.Param("cedula"))
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Identificación inválida."})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	rows, err := c.db.Query(requestCtx, `
		WITH registros AS (
			SELECT NULLIF(BTRIM("nombreInstitucion"), '') AS institucion,
				NULLIF(BTRIM(carrera), '') AS carrera,
				NULLIF(BTRIM(jornada), '') AS jornada,
				NULLIF(BTRIM("perNombre"), '') AS periodo,
				NULLIF(BTRIM("cantonCampus"), '') AS canton,
				NULLIF(BTRIM("parroquiaCampus"), '') AS parroquia,
				NULLIF(BTRIM("provinciaCampus"), '') AS provincia,
				"notaPostula" AS nota, ts
			FROM cupos
			WHERE cedula = $1
		)
		SELECT COALESCE(institucion, ''), COALESCE(carrera, ''), COALESCE(jornada, ''),
			concat_ws(', ', canton, NULLIF(parroquia, canton),
				CASE WHEN provincia IS DISTINCT FROM canton AND provincia IS DISTINCT FROM parroquia THEN provincia END),
			COALESCE(nota::text, ''), COALESCE(periodo, '')
		FROM registros
		WHERE COALESCE(institucion, carrera, jornada, canton, parroquia, provincia, nota::text, periodo) IS NOT NULL
		ORDER BY ts DESC NULLS LAST, institucion, carrera`, cedula)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudieron consultar los cupos universitarios."})
		return
	}

	type cupo struct {
		Institucion string `json:"nombreInstitucion"`
		Carrera     string `json:"carrera"`
		Jornada     string `json:"jornada"`
		Campus      string `json:"campus"`
		Nota        string `json:"notaPostula"`
		Periodo     string `json:"perNombre"`
	}
	cupos, err := pgx.AppendRows([]cupo{}, rows, pgx.RowToStructByPos[cupo])
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudieron consultar los cupos universitarios."})
		return
	}
	ctx.JSON(http.StatusOK, cupos)
}

func (c *EstablecimientosController) InstitucionesDocente(ctx *gin.Context) {
	cedula, ok := utils.NormalizeCedula(ctx.Param("cedula"))
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Identificación inválida."})
		return
	}

	identificaciones := []string{cedula}
	if cedula[0] == '0' {
		identificaciones = append(identificaciones, cedula[1:])
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	rows, err := c.db.Query(requestCtx, `
		WITH registros AS (
			SELECT DISTINCT "codAmie"
			FROM docentes
			WHERE "numIdentificacion" = ANY($1::text[])
			  AND NULLIF(BTRIM("codAmie"), '') IS NOT NULL
		)
		SELECT DISTINCT e."insestCodigo"::text,
			COALESCE(NULLIF(BTRIM(e."insInstitucion_inDescripcion"), ''), 'Unidad educativa')
		FROM registros r
		JOIN establecimientos e ON r."codAmie" = COALESCE(
			NULLIF(BTRIM(e.codigo_amie), ''), NULLIF(BTRIM(e."insInstitucion_insAmie"), '')
		)
		WHERE e."insestCodigo" > 0
		ORDER BY 2, 1`, identificaciones)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudieron consultar los registros docentes."})
		return
	}

	type institucionDocente struct {
		Codigo string `json:"codigo"`
		Nombre string `json:"nombre"`
	}
	instituciones, err := pgx.AppendRows([]institucionDocente{}, rows, pgx.RowToStructByPos[institucionDocente])
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudieron consultar los registros docentes."})
		return
	}
	ctx.JSON(http.StatusOK, instituciones)
}

func (c *EstablecimientosController) Docentes(ctx *gin.Context) {
	codigo, err := strconv.ParseInt(ctx.Param("codigo"), 10, 64)
	if err != nil || codigo <= 0 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Código de establecimiento inválido."})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	var institucion string
	var docentes []struct {
		Codigo string `json:"codigo"`
		Nombre string `json:"nombre"`
	}
	err = c.db.QueryRow(requestCtx, `
		WITH plantel AS (
			SELECT COALESCE(NULLIF(BTRIM("insInstitucion_inDescripcion"), ''), 'Unidad educativa') AS nombre,
				COALESCE(NULLIF(BTRIM(codigo_amie), ''), NULLIF(BTRIM("insInstitucion_insAmie"), '')) AS amie
			FROM establecimientos
			WHERE "insestCodigo" = $1
			LIMIT 1
		)
		SELECT p.nombre, (
			SELECT COALESCE(jsonb_agg(jsonb_build_object(
				'codigo', COALESCE(d."codPersona"::text, ''),
				'nombre', COALESCE(NULLIF(BTRIM(d."nomPersona"), ''), 'Nombre no disponible')
			) ORDER BY d."nomPersona", d."codPersona"), '[]'::jsonb)
			FROM docentes d
			WHERE d."codAmie" = p.amie
		)
		FROM plantel p`, codigo).Scan(&institucion, &docentes)
	switch err {
	case nil:
		ctx.JSON(http.StatusOK, gin.H{"institucion": institucion, "docentes": docentes})
	case pgx.ErrNoRows:
		ctx.JSON(http.StatusNotFound, gin.H{"error": "No se encontró la unidad educativa."})
	default:
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudo cargar la lista de docentes."})
	}
}

func (c *EstablecimientosController) cedulaDocente(ctx *gin.Context) (string, int) {
	plantel, err := strconv.ParseInt(ctx.Param("codigo"), 10, 64)
	if err != nil || plantel <= 0 {
		return "", http.StatusNotFound
	}
	docente, err := strconv.ParseInt(ctx.Param("docente"), 10, 64)
	if err != nil || docente <= 0 {
		return "", http.StatusNotFound
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 5*time.Second)
	defer cancel()
	var identificacion string
	err = c.db.QueryRow(requestCtx, `
		SELECT d."numIdentificacion"
		FROM establecimientos e
		JOIN docentes d ON d."codAmie" = COALESCE(
			NULLIF(BTRIM(e.codigo_amie), ''), NULLIF(BTRIM(e."insInstitucion_insAmie"), '')
		)
		WHERE e."insestCodigo" = $1
		  AND d."codPersona" = $2
		  AND NULLIF(BTRIM(d."numIdentificacion"), '') IS NOT NULL
		LIMIT 1`, plantel, docente).Scan(&identificacion)
	if err == pgx.ErrNoRows {
		return "", http.StatusNotFound
	}
	if err != nil {
		return "", http.StatusInternalServerError
	}
	cedula, ok := utils.NormalizeCedula(identificacion)
	if !ok {
		return "", http.StatusNotFound
	}
	return cedula, http.StatusOK
}

func (c *EstablecimientosController) FotoDocente(ctx *gin.Context) {
	cedula, status := c.cedulaDocente(ctx)
	if status != http.StatusOK {
		ctx.Status(status)
		return
	}
	c.images.serveByCedula(ctx, cedula)
}

func (c *EstablecimientosController) FichaDocente(ctx *gin.Context) {
	ctx.Header("Cache-Control", "private, no-store")
	cedula, status := c.cedulaDocente(ctx)
	switch status {
	case http.StatusOK:
		ctx.JSON(http.StatusOK, gin.H{"cedula": cedula})
	case http.StatusNotFound:
		ctx.JSON(status, gin.H{"error": "No se encontró una identificación para abrir esta ficha."})
	default:
		ctx.JSON(status, gin.H{"error": "No se pudo abrir la ficha del docente."})
	}
}

func (c *EstablecimientosController) Cursos(ctx *gin.Context) {
	codigo, err := strconv.ParseInt(ctx.Param("codigo"), 10, 64)
	if err != nil || codigo <= 0 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Código de establecimiento inválido."})
		return
	}
	anio, err := strconv.ParseInt(ctx.DefaultQuery("anio", strconv.Itoa(codigoAnioLectivoActual)), 10, 32)
	if err != nil || anio <= 0 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Código de año lectivo inválido."})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	var cursos []cursoEstablecimiento
	var estudiantes int64
	err = c.db.QueryRow(requestCtx, `
		WITH ciclos AS (
			SELECT DISTINCT r."reanleCodigo"::bigint AS "reanleCodigo"
			FROM establecimientos e
			JOIN regimen r ON r."regCodigo" = e."regCodigo"
			WHERE e."insestCodigo" = $1 AND r."anilecCodigo" = $2
		), cursos_filtrados AS (
			SELECT DISTINCT c."curCodigo", c."reanleCodigo",
				COALESCE(NULLIF(BTRIM(REPLACE(g."graDescripcion", 'A¥OS', 'AÑOS')), ''), 'Grado no disponible') AS grado
			FROM cursos c
			LEFT JOIN grados g ON g."graCodigo" = c."graCodigo"
			WHERE c."insestCodigo" = $1
			  AND c."curCodigo" IS NOT NULL
			  AND c."reanleCodigo" IN (SELECT "reanleCodigo" FROM ciclos)
		), paralelos_por_curso AS (
			SELECT p."curCodigo", c."reanleCodigo",
				jsonb_agg(
					jsonb_build_object(
						'codigo', COALESCE(p."curparCodigo"::text, ''),
						'nombre', COALESCE(NULLIF(BTRIM(p."nombreParalelo"), ''), 'Paralelo sin nombre'),
						'estudiantes', (
							SELECT COUNT(*)
							FROM estudiantes s
							WHERE s."curparCodigo" = p."curparCodigo"
							  AND s."reanleCodigo" = c."reanleCodigo"
						)
					) ORDER BY p."nombreParalelo", p."curparCodigo"
				) AS paralelos
			FROM paralelos p
			JOIN (SELECT DISTINCT "curCodigo", "reanleCodigo" FROM cursos_filtrados) c USING ("curCodigo")
			GROUP BY p."curCodigo", c."reanleCodigo"
		), total_estudiantes AS (
			SELECT COALESCE(SUM((
				SELECT COUNT(*) FROM estudiantes s
				WHERE s."insestCodigo" = $1 AND s."reanleCodigo" = ciclo."reanleCodigo"
			)), 0)::bigint AS total
			FROM ciclos ciclo
		)
		SELECT COALESCE(jsonb_agg(
			jsonb_build_object('grado', c.grado, 'paralelos', COALESCE(p.paralelos, '[]'::jsonb))
			ORDER BY CASE
				WHEN c.grado ILIKE '%BACHILLERATO%' THEN 1
				WHEN c.grado ILIKE '%BASICA%' OR c.grado ILIKE '%BÁSICA%' THEN 2
				WHEN c.grado ILIKE 'GRUPO%' THEN 3
				ELSE 4
			END,
			substring(c.grado FROM '[0-9]+')::numeric DESC NULLS LAST,
			c.grado, c."curCodigo", c."reanleCodigo"
		), '[]'::jsonb), (SELECT total FROM total_estudiantes)
		FROM cursos_filtrados c
		LEFT JOIN paralelos_por_curso p USING ("curCodigo", "reanleCodigo")`, codigo, int32(anio)).Scan(&cursos, &estudiantes)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudieron cargar los cursos."})
		return
	}
	ctx.JSON(http.StatusOK, gin.H{"cursos": cursos, "estudiantes": estudiantes})
}

func (c *EstablecimientosController) EstudiantesDelParalelo(ctx *gin.Context) {
	ctx.Header("Cache-Control", "private, no-store")

	plantel, plantelErr := strconv.ParseInt(ctx.Param("codigo"), 10, 64)
	paralelo, paraleloErr := strconv.ParseInt(ctx.Param("paralelo"), 10, 64)
	anio, anioErr := strconv.ParseInt(ctx.Query("anio"), 10, 32)
	if plantelErr != nil || paraleloErr != nil || anioErr != nil || plantel <= 0 || paralelo <= 0 || anio <= 0 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Plantel, paralelo o año lectivo inválido."})
		return
	}

	requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), 10*time.Second)
	defer cancel()

	rows, err := c.db.Query(requestCtx, `
		SELECT DISTINCT BTRIM(s."estIdentificacion"::text), COALESCE(BTRIM(s."estNombres"::text), '')
		FROM estudiantes s
		WHERE s."insestCodigo" = $1
		  AND s."curparCodigo" = $2
		  AND BTRIM(s."estIdentificacion"::text) <> ''
		  AND EXISTS (
			SELECT 1
			FROM paralelos p
			JOIN cursos c ON c."curCodigo" = p."curCodigo" AND c."insestCodigo" = $1
			JOIN establecimientos e ON e."insestCodigo" = c."insestCodigo"
			JOIN regimen r ON r."regCodigo" = e."regCodigo" AND r."reanleCodigo" = c."reanleCodigo"
			WHERE p."curparCodigo" = $2
			  AND r."anilecCodigo" = $3
			  AND c."reanleCodigo" = s."reanleCodigo"
		  )
		ORDER BY 2, 1`, plantel, paralelo, int32(anio))
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudo cargar la lista de estudiantes."})
		return
	}
	estudiantes, err := pgx.AppendRows([]models.EstudianteParalelo{}, rows, pgx.RowToStructByPos[models.EstudianteParalelo])
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudo cargar la lista de estudiantes."})
		return
	}
	ctx.JSON(http.StatusOK, estudiantes)
}
