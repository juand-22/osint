package services

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"backend/src/models"
	"backend/src/utils"
)

const (
	countCap = 1000

	// compactCheckInterval controla cada cuánto se revalida que la tabla
	// compacta de nombres siga sincronizada con personas. Así se puede
	// reconstruir tras una importación sin reiniciar la API.
	compactCheckInterval = 30 * time.Second
)

const searchSelectColumns = `
			COALESCE(cedula::text, ''),
			COALESCE(nombre, ''),
			COALESCE(lugar_nacimiento, '')`

// selectColumns contiene los campos que muestra la ficha completa.
const selectColumns = `
			COALESCE(cedula::text, ''),
			COALESCE(individual_dactilar, ''),
			COALESCE(nombre, ''),
			COALESCE(lugar_nacimiento, ''),
			COALESCE(domicilio, ''),
			COALESCE(fecha_nacimiento, ''),
			COALESCE(fecha_expedicion::text, ''),
			COALESCE(estado_civil, ''),
			COALESCE(sexo, ''),
			COALESCE(nacionalidad, ''),
			COALESCE(instruccion, ''),
			COALESCE(condicion_ciudadano, ''),
			COALESCE(nombre_padre, ''),
			COALESCE(nombre_madre, ''),
			COALESCE(cedula_padre::text, ''),
			COALESCE(cedula_madre::text, ''),
			COALESCE(conyuge, ''),
			COALESCE(cedula_conyuge::text, '')`

type personaScanner interface {
	Scan(dest ...any) error
}

func scanPersona(scanner personaScanner) (models.Persona, error) {
	var persona models.Persona
	err := scanner.Scan(
		&persona.Cedula,
		&persona.IndividualDactilar,
		&persona.Nombre,
		&persona.Direccion,
		&persona.Domicilio,
		&persona.FechaNacimiento,
		&persona.FechaExpedicion,
		&persona.EstadoCivil,
		&persona.Sexo,
		&persona.Nacionalidad,
		&persona.Instruccion,
		&persona.CondicionCiudadano,
		&persona.NombrePadre,
		&persona.NombreMadre,
		&persona.CedulaPadre,
		&persona.CedulaMadre,
		&persona.Conyuge,
		&persona.CedulaConyuge,
	)
	if err != nil {
		return models.Persona{}, err
	}

	return persona, nil
}

// PersonasService ejecuta la búsqueda paginada sobre la tabla personas.
type PersonasService struct {
	db *pgxpool.Pool

	compactMu      sync.Mutex
	compactReady   bool
	compactChecked time.Time
}

func NewPersonasService(db *pgxpool.Pool) *PersonasService {
	return &PersonasService{db: db}
}

// ByCedula devuelve la ficha local de una persona con coincidencia exacta.
func (s *PersonasService) ByCedula(ctx context.Context, cedula string) (models.Persona, error) {
	persona, err := scanPersona(s.db.QueryRow(ctx, fmt.Sprintf(`
		SELECT %s
		FROM personas
		WHERE cedula = ANY($1)
		ORDER BY (cedula = $2) DESC, id DESC
		LIMIT 1`, selectColumns), cedulaLookupValues(cedula), cedula))
	if err != nil {
		return models.Persona{}, err
	}

	persona.Cedula = cedula
	return persona, nil
}

// VistaPreviaPorCedula consulta solo los campos adicionales de la ficha rápida.
func (s *PersonasService) VistaPreviaPorCedula(ctx context.Context, cedula string) (models.PersonaVistaPrevia, error) {
	var preview models.PersonaVistaPrevia
	err := s.db.QueryRow(ctx, `
		SELECT COALESCE(individual_dactilar, ''),
		       COALESCE(fecha_expedicion::text, ''),
		       COALESCE(fecha_nacimiento, ''),
		       COALESCE(nombre_madre, ''),
		       COALESCE(nombre_padre, ''),
		       COALESCE(sexo, ''),
		       COALESCE(nacionalidad, '')
		FROM personas
		WHERE cedula = ANY($1)
		ORDER BY (cedula = $2) DESC, id DESC
		LIMIT 1`, cedulaLookupValues(cedula), cedula).Scan(
		&preview.IndividualDactilar,
		&preview.FechaExpedicion,
		&preview.FechaNacimiento,
		&preview.NombreMadre,
		&preview.NombrePadre,
		&preview.Sexo,
		&preview.Nacionalidad,
	)
	return preview, err
}

// FamiliaPorCedula encuentra hermanos por cédulas parentales e hijos por la cédula consultada.
func (s *PersonasService) FamiliaPorCedula(ctx context.Context, cedula string) (models.PersonaFamilyResponse, error) {
	persona := models.Persona{Cedula: cedula}
	err := s.db.QueryRow(ctx, `
		SELECT COALESCE(cedula_madre::text, ''), COALESCE(cedula_padre::text, ''), COALESCE(sexo, '')
		FROM personas
		WHERE cedula = ANY($1)
		ORDER BY (cedula = $2) DESC, id DESC
		LIMIT 1`, cedulaLookupValues(cedula), cedula).Scan(&persona.CedulaMadre, &persona.CedulaPadre, &persona.Sexo)
	if err != nil {
		return models.PersonaFamilyResponse{}, err
	}

	hermanos, err := s.findSiblings(ctx, persona)
	if err != nil {
		return models.PersonaFamilyResponse{}, err
	}

	hijos, err := s.findChildren(ctx, persona)
	if err != nil {
		return models.PersonaFamilyResponse{}, err
	}

	return models.PersonaFamilyResponse{Hermanos: hermanos, Hijos: hijos}, nil
}

func cedulaLookupValues(value string) []string {
	normalized, ok := utils.NormalizeCedula(value)
	if !ok {
		return []string{}
	}

	values := []string{normalized}
	if strings.HasPrefix(normalized, "0") {
		values = append(values, normalized[1:])
	}
	return values
}

func (s *PersonasService) findSiblings(ctx context.Context, persona models.Persona) ([]models.PersonaFamiliar, error) {
	cedulaMadre := cedulaLookupValues(persona.CedulaMadre)
	cedulaPadre := cedulaLookupValues(persona.CedulaPadre)
	if len(cedulaMadre) == 0 && len(cedulaPadre) == 0 {
		return []models.PersonaFamiliar{}, nil
	}

	const query = `
		SELECT COALESCE(cedula::text, ''), COALESCE(nombre, '')
		FROM personas
		WHERE (
		    (cedula_madre <> '' AND cedula_madre = ANY($1::text[]))
		    OR (cedula_padre <> '' AND cedula_padre = ANY($2::text[]))
		  )
		  AND (
		    COALESCE(cedula, '') = ''
		    OR cedula <> ALL($3::text[])
		  )
		ORDER BY id DESC`

	return s.queryFamilyMembers(ctx, query, cedulaMadre, cedulaPadre, cedulaLookupValues(persona.Cedula))
}

func (s *PersonasService) findChildren(ctx context.Context, persona models.Persona) ([]models.PersonaFamiliar, error) {
	cedulas := cedulaLookupValues(persona.Cedula)
	if len(cedulas) == 0 {
		return []models.PersonaFamiliar{}, nil
	}

	parentColumn := ""
	switch strings.ToUpper(strings.TrimSpace(persona.Sexo)) {
	case "HOMBRE":
		parentColumn = "cedula_padre"
	case "MUJER":
		parentColumn = "cedula_madre"
	default:
		return []models.PersonaFamiliar{}, nil
	}

	query := fmt.Sprintf(`
		SELECT COALESCE(cedula::text, ''), COALESCE(nombre, '')
		FROM personas
		WHERE %s <> ''
		  AND %s = ANY($1::text[])
		  AND (
		    COALESCE(cedula, '') = ''
		    OR cedula <> ALL($1::text[])
		  )
		ORDER BY id DESC`, parentColumn, parentColumn)

	return s.queryFamilyMembers(ctx, query, cedulas)
}

func (s *PersonasService) queryFamilyMembers(ctx context.Context, query string, args ...any) ([]models.PersonaFamiliar, error) {
	rows, err := s.db.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	personas := make([]models.PersonaFamiliar, 0)
	for rows.Next() {
		var persona models.PersonaFamiliar
		if err := rows.Scan(&persona.Cedula, &persona.Nombre); err != nil {
			return nil, err
		}
		personas = append(personas, persona)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	return personas, nil
}

// compactAvailable indica si existe la tabla compacta de nombres y si sigue
// sincronizada con personas (mismo id máximo). Se cachea unos segundos para no
// consultarlo en cada búsqueda.
func (s *PersonasService) compactAvailable(ctx context.Context) bool {
	s.compactMu.Lock()
	defer s.compactMu.Unlock()

	if !s.compactChecked.IsZero() && time.Since(s.compactChecked) < compactCheckInterval {
		return s.compactReady
	}

	s.compactChecked = time.Now()
	s.compactReady = false
	// max(id) sobre la clave primaria es una lectura de índice casi inmediata.
	if err := s.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM personas_nombre_meta
			WHERE max_id = (SELECT max(id) FROM personas)
			  AND COALESCE(fecha_normalizada, false)
		)`).Scan(&s.compactReady); err != nil {
		// Si la tabla compacta o su meta todavía no existen, se usa personas.
		s.compactReady = false
	}
	return s.compactReady
}

// pageIDs obtiene los ids de una página desde la tabla compacta. El plan se
// fija aquí porque en la consulta que además recupera la ficha por clave
// primaria no se puede desactivar el índice sin afectar esa recuperación.
func (s *PersonasService) pageIDs(ctx context.Context, condition string, args []any, limit, offset int, forceBitmap bool) ([]int64, error) {
	query := fmt.Sprintf(`
		SELECT id FROM personas_nombre
		WHERE %s
		ORDER BY id DESC
		LIMIT $%d OFFSET $%d`,
		condition,
		len(args)+1,
		len(args)+2,
	)

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if forceBitmap {
		// Solo queda el bitmap del GIN: ni recorrido de índice ni secuencial.
		for _, setting := range []string{
			"SET LOCAL enable_indexscan = off",
			"SET LOCAL enable_seqscan = off",
		} {
			if _, err := tx.Exec(ctx, setting); err != nil {
				return nil, err
			}
		}
	} else {
		// Término frecuente y sin otros filtros: el recorrido inverso del
		// índice de id se detiene en la primera página.
		for _, setting := range []string{
			"SET LOCAL enable_bitmapscan = off",
			"SET LOCAL enable_seqscan = off",
		} {
			if _, err := tx.Exec(ctx, setting); err != nil {
				return nil, err
			}
		}
	}

	queryArgs := append(append([]any{}, args...), limit, offset)
	rows, err := tx.Query(ctx, query, queryArgs...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	ids := make([]int64, 0, limit)
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	return ids, nil
}

// Search devuelve una página de personas junto con el total (limitado a
// countCap) y si existen más resultados.
func (s *PersonasService) Search(ctx context.Context, filters models.PersonasFilters) (models.PersonasResponse, error) {
	where := make([]string, 0, 5)
	filterArgs := make([]any, 0, 5)
	// textPatterns guarda cada patrón de texto aplicado. Sirve para saber si
	// alguno puede aprovechar los índices de trigramas (ver lacksTrigrams).
	textPatterns := make([]string, 0, 5)
	// nameArgs apunta a los patrones de nombre dentro de filterArgs y
	// namePatterns guarda sus valores, para reconstruir la condición sobre
	// personas o sobre la tabla compacta sin duplicar argumentos.
	nameArgs := make([]int, 0, 3)
	namePatterns := make([]string, 0, 3)

	addFilter := func(column, pattern string, normalize bool) {
		if pattern == "" {
			return
		}
		expression := column
		if normalize {
			expression = utils.NormalizedSQL(column)
		}
		filterArgs = append(filterArgs, pattern)
		textPatterns = append(textPatterns, pattern)
		where = append(where, fmt.Sprintf("%s LIKE $%d ESCAPE '\\'", expression, len(filterArgs)))
	}

	addFilter("COALESCE(cedula::text, '')", utils.NumberPattern(filters.Cedula), false)

	// La provincia son los dos primeros dígitos de la cédula. Se usan dos
	// condiciones: left(cedula, 2) aprovecha el índice (left, id DESC) para
	// la paginación, y el rango de cédula permite que el conteo lea solo el
	// tramo necesario del índice en lugar de recorrerlo completo.
	if filters.Provincia != "" {
		filterArgs = append(filterArgs, filters.Provincia, utils.NextProvincia(filters.Provincia))
		where = append(where, fmt.Sprintf(
			"left(cedula, 2) = $%d AND cedula >= $%d AND cedula < $%d",
			len(filterArgs)-1,
			len(filterArgs)-1,
			len(filterArgs),
		))
	}

	// La edad se traduce a un rango de fechas de nacimiento. fecha_nacimiento
	// es texto ISO (YYYY-MM-DD), así que la comparación lexicográfica equivale
	// a la cronológica y evita un cast que fallaría con valores malformados.
	var ageRange utils.AgeRange
	hasAge := false
	ageAfterArg := 0
	ageUntilArg := 0
	if parsed, ok := utils.ParseAgeRange(filters.Edad, time.Now()); ok {
		ageRange = parsed
		hasAge = true
		filterArgs = append(filterArgs, ageRange.After, ageRange.Until)
		ageAfterArg = len(filterArgs) - 1
		ageUntilArg = len(filterArgs)
	}

	// La búsqueda por nombre siempre es amplia: cada palabra debe aparecer en
	// el nombre, sin importar el orden ni la posición que ocupe dentro del
	// texto. Un término único equivale a una búsqueda por subcadena.
	for _, term := range utils.NameTerms(filters.Nombre) {
		pattern := utils.LikePattern(term)
		if pattern == "" {
			continue
		}
		filterArgs = append(filterArgs, pattern)
		textPatterns = append(textPatterns, pattern)
		nameArgs = append(nameArgs, len(filterArgs))
		namePatterns = append(namePatterns, pattern)
	}

	nameHasTrigrams := false
	for _, pattern := range namePatterns {
		if !utils.LacksTrigrams(pattern) {
			nameHasTrigrams = true
			break
		}
	}

	// La tabla compacta (id, nombre normalizado, cédula, fecha de nacimiento)
	// solo se usa cuando el nombre puede filtrarse por trigramas o cuando hay
	// una edad y ningún filtro de cédula/provincia: esos dos no tienen índice
	// en la tabla compacta y guiarían un recorrido hacia atrás de millones de
	// filas. Así el recheck del GIN lee ~2 GB en lugar del heap de 14 GB, que
	// no cabe en caché y provoca lecturas aleatorias de varios segundos.
	ageGuidesCompact := hasAge && filters.Cedula == "" && filters.Provincia == ""
	useCompact := (nameHasTrigrams || ageGuidesCompact) && s.compactAvailable(ctx)

	nameExpression := utils.NormalizedSQL("COALESCE(nombre, '')")
	fromTable := "personas"
	if useCompact {
		nameExpression = "nombre_norm"
		fromTable = "personas_nombre"
	}

	if hasAge {
		dateExpression := utils.NormalizedDateSQL("fecha_nacimiento")
		if useCompact {
			dateExpression = "fecha_nacimiento"
		}
		where = append(where, fmt.Sprintf(
			"%s > $%d AND %s <= $%d",
			dateExpression,
			ageAfterArg,
			dateExpression,
			ageUntilArg,
		))
	}

	for _, argIndex := range nameArgs {
		where = append(where, fmt.Sprintf(
			"%s LIKE $%d ESCAPE '\\'",
			nameExpression,
			argIndex,
		))
	}

	condition := "TRUE"
	if len(where) > 0 {
		condition = strings.Join(where, " AND ")
	}

	var total int64
	var totalCapped bool

	// Un patrón de menos de 3 caracteres no contiene un trigrama completo que
	// aparezca en cualquier posición del texto, así que el índice GIN no puede
	// filtrar: degenera en construir un bitmap con las 21M de filas antes de
	// poder cortar en el límite (más de 11 s para "a"). En ese caso se omite el
	// conteo y se devuelve el tope, igual que cuando el resultado supera
	// countCap.
	shortText := len(textPatterns) > 0
	for _, pattern := range textPatterns {
		if !utils.LacksTrigrams(pattern) {
			shortText = false
			break
		}
	}

	if len(where) == 0 {
		// Contar 21M de filas exactas en cada búsqueda vacía es demasiado
		// lento: usamos la estimación de pg_class (la mantiene ANALYZE).
		if err := s.db.QueryRow(ctx,
			`SELECT GREATEST(reltuples, 0)::bigint FROM pg_class WHERE oid = 'public.personas'::regclass`,
		).Scan(&total); err != nil {
			return models.PersonasResponse{}, err
		}
		if total == 0 {
			if err := s.db.QueryRow(ctx, "SELECT count(*) FROM personas").Scan(&total); err != nil {
				return models.PersonasResponse{}, err
			}
		}
	} else if shortText {
		total = countCap
		totalCapped = true
	} else {
		countQuery := fmt.Sprintf(
			"SELECT count(*) FROM (SELECT 1 FROM %s WHERE %s LIMIT %d) AS limited",
			fromTable,
			condition,
			countCap+1,
		)

		// El conteo se corta en 1001 filas, pero el planificador a veces elige
		// un recorrido secuencial: al no saber cuántas filas cumplen el filtro,
		// descarta millones antes de llegar al límite. Desactivando el seqscan
		// se ve obligado a usar los índices, que sí permiten cortar en cuanto
		// se alcanza el límite. La transacción es de solo lectura y el ajuste
		// se descarta con el rollback.
		tx, err := s.db.Begin(ctx)
		if err != nil {
			return models.PersonasResponse{}, err
		}
		defer func() { _ = tx.Rollback(ctx) }()

		if _, err := tx.Exec(ctx, "SET LOCAL enable_seqscan = off"); err != nil {
			return models.PersonasResponse{}, err
		}

		// El conteo solo aporta un número aproximado (se corta en 1000). Si un
		// término muy común hace que construir el bitmap del GIN tarde varios
		// segundos, se cancela y se devuelve el tope en lugar de arriesgar el
		// tiempo total de la petición.
		if _, err := tx.Exec(ctx, "SET LOCAL statement_timeout = '3000ms'"); err != nil {
			return models.PersonasResponse{}, err
		}

		// Con provincia, el planificador subestima el costo de filtrar por
		// provincia porque las filas están agrupadas al principio de los ids y
		// supone una distribución uniforme: elegía recorrer la clave primaria
		// hacia atrás descartando millones de filas. Un random_page_cost local
		// muy bajo hace que prefiera idx_personas_provincia_id, que corta en
		// cuanto alcanza el límite de 1001. La tabla compacta no tiene índice
		// de provincia: allí el GIN del nombre ya acota el resultado.
		if !useCompact && filters.Provincia != "" {
			if _, err := tx.Exec(ctx, "SET LOCAL random_page_cost = 0.01"); err != nil {
				return models.PersonasResponse{}, err
			}
		}

		if err := tx.QueryRow(ctx, countQuery, filterArgs...).Scan(&total); err != nil {
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.Code == "57014" {
				// statement_timeout: el conteo no llegó a 1001 antes del
				// límite, así que se informa el tope.
				total = countCap
				totalCapped = true
			} else {
				return models.PersonasResponse{}, err
			}
		}

		if total > countCap {
			total = countCap
			totalCapped = true
		}

		// Libera la conexión del conteo antes de ejecutar la consulta de la
		// página, para no retener dos conexiones del pool a la vez.
		_ = tx.Rollback(ctx)
	}

	offset := (filters.Page - 1) * filters.PageSize

	// useProvinceIndex indica que el filtro de provincia es el que debe guiar el
	// plan. Las filas de cada provincia están agrupadas en un tramo de ids, así
	// que un recorrido hacia atrás de la clave primaria descarta millones de
	// filas antes de encontrar la primera coincidencia; el planificador supone
	// una distribución uniforme y elige ese plan aunque sea mucho más lento.
	// También se usa cuando el texto no puede aprovechar trigramas (<3 letras):
	// sin índice de texto, recorrer la provincia es la única forma de acotar.
	useProvinceIndex := filters.Provincia != "" && (len(textPatterns) == 0 || shortText)
	useAgeIndex := hasAge && filters.Cedula == "" && filters.Provincia == "" && !useCompact

	// El recorrido inverso del índice de id solo conviene cuando el nombre es
	// el único filtro: si además hay edad, provincia o cédula, la selectividad
	// combinada es mucho menor y el recorrido tendría que descartar millones
	// de filas antes de juntar una página.
	nameOnly := filters.Cedula == "" && filters.Provincia == "" && !hasAge

	var query string
	var queryArgs []any

	// runner ejecuta la consulta de la página. La tabla compacta usa dos
	// fases para poder fijar el plan de cada una por separado.
	var runner interface {
		Query(context.Context, string, ...any) (pgx.Rows, error)
	} = s.db

	if useCompact {
		// Con edad u otros filtros conviene el bitmap del GIN del nombre, que
		// ya trae solo las coincidencias. Sin nombre no hay GIN que usar: se
		// recorre el índice de id hacia atrás, que para edades habituales
		// encuentra la página en pocas filas.
		forceBitmap := nameHasTrigrams && !(totalCapped && nameOnly)
		ids, err := s.pageIDs(ctx, condition, filterArgs, filters.PageSize+1, offset, forceBitmap)
		if err != nil {
			return models.PersonasResponse{}, err
		}
		if ids == nil {
			ids = []int64{}
		}

		// La ficha completa se recupera por clave primaria: como mucho
		// page_size lecturas puntuales en lugar de miles de páginas del heap.
		query = fmt.Sprintf(`
			SELECT %s
			FROM personas
			WHERE id = ANY($1)
			ORDER BY id DESC`,
			searchSelectColumns,
		)
		queryArgs = []any{ids}
	} else {
		query = fmt.Sprintf(`
			SELECT %s
			FROM personas
			WHERE %s
			ORDER BY id DESC
			LIMIT $%d OFFSET $%d`,
			searchSelectColumns,
			condition,
			len(filterArgs)+1,
			len(filterArgs)+2,
		)
		queryArgs = append(append([]any{}, filterArgs...), filters.PageSize+1, offset)

		// Cuando la provincia guía el plan se fuerza un random_page_cost muy
		// bajo para que el planificador prefiera idx_personas_provincia_id en
		// lugar del recorrido inverso de la clave primaria, que descarta
		// millones de filas. Con texto de 1-2 caracteres también se desactiva
		// el bitmapscan: sin trigramas el GIN degenera en un bitmap con las
		// 21M de filas y el plan se vuelve más lento que un recorrido normal.
		// Los ajustes son locales a la transacción y se descartan con el
		// rollback.
		if useProvinceIndex || shortText || useAgeIndex {
			tx, err := s.db.Begin(ctx)
			if err != nil {
				return models.PersonasResponse{}, err
			}
			defer func() { _ = tx.Rollback(ctx) }()

			if useProvinceIndex {
				if _, err := tx.Exec(ctx, "SET LOCAL random_page_cost = 0.01"); err != nil {
					return models.PersonasResponse{}, err
				}
			}

			if shortText {
				if _, err := tx.Exec(ctx, "SET LOCAL enable_bitmapscan = off"); err != nil {
					return models.PersonasResponse{}, err
				}
			}

			if useAgeIndex {
				if _, err := tx.Exec(ctx, "SET LOCAL enable_seqscan = off"); err != nil {
					return models.PersonasResponse{}, err
				}
			}

			runner = tx
		}
	}

	rows, err := runner.Query(ctx, query, queryArgs...)
	if err != nil {
		return models.PersonasResponse{}, err
	}
	defer rows.Close()

	personas := make([]models.PersonaResumen, 0, filters.PageSize)
	hasMore := false

	for rows.Next() {
		var persona models.PersonaResumen
		if err := rows.Scan(&persona.Cedula, &persona.Nombre, &persona.Direccion); err != nil {
			return models.PersonasResponse{}, err
		}

		if len(personas) >= filters.PageSize {
			hasMore = true
			continue
		}

		personas = append(personas, persona)
	}

	if err := rows.Err(); err != nil {
		return models.PersonasResponse{}, err
	}

	totalPages := 0
	if total > 0 {
		totalPages = int((total + int64(filters.PageSize) - 1) / int64(filters.PageSize))
	}

	return models.PersonasResponse{
		Data:        personas,
		Total:       total,
		TotalCapped: totalCapped,
		Page:        filters.Page,
		PageSize:    filters.PageSize,
		TotalPages:  totalPages,
		HasMore:     hasMore,
	}, nil
}
