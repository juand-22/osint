# OSINT · Consulta de personas

Buscador OSINT sobre la tabla `personas` de PostgreSQL. El backend está hecho en Go con Gin para las rutas HTTP y el frontend en React + TypeScript.

## Funcionalidad

- Búsqueda en vivo mientras se escribe (con debounce de 320 ms).
- Filtros por cédula, nombre, provincia (dos primeros dígitos de la cédula) y edad (exacta o rango).
- Búsqueda de nombres sin distinguir mayúsculas ni acentos.
- Paginación y selector de resultados por página.
- Botón «Copiar nombres» que copia al portapapeles los nombres de la página visible, uno por línea.
- Ficha de detalle con fotografía servida desde el backend.
- Indicador de RUC consultado en línea al SRI (cédula + `001`) y consulta opcional de información tributaria y establecimientos.
- Total exacto para búsquedas pequeñas y conteo limitado a 1.000 para búsquedas muy amplias.
- Acceso público a las consultas de personas y unidades educativas.

## Requisitos

- Go 1.27 o superior (según `backend/go.mod`).
- Node.js 22 o superior.
- PostgreSQL con la base `osint2` y la tabla `personas`.
- Acceso de lectura a la carpeta de imágenes (`image_root`, por defecto `D:\cedulas`).

## Configuración

Copia `backend/.env.example` a `backend/.env` y ajusta las credenciales:

```env
host=localhost
port=5432
username=postgres
password=tu_password
database=osint2
sslmode=disable
server_port=8090
image_source=folders
image_sqlite_path=D:\fotos_cedulas_blob.db
image_root=D:\cedulas
jwt_secret=
```

Configura un secreto aleatorio de al menos 32 caracteres en `jwt_secret`. El backend lo usa para validar las sesiones ya emitidas en las rutas protegidas.

El backend confía en `X-Forwarded-For` solo cuando la conexión llega desde `127.0.0.1` o `::1`. Si usas Nginx en el mismo equipo, sobrescribe el encabezado con la IP del cliente (`proxy_set_header X-Forwarded-For $remote_addr;`). Si Nginx está en otro host o contenedor, ajusta las IP confiables en `backend/src/routes/routes.go` para que coincidan exactamente con el proxy.

El backend permite solicitudes CORS desde cualquier origen y los encabezados anunciados en la solicitud preflight.

`image_source` selecciona la fuente local de fotos.

- `folders` (predeterminado) busca `{cedula}.jpg` primero en `image_root` y luego en las carpetas y bases SQLite locales adicionales.
- `sqlite` busca `personas.cedula` en `image_sqlite_path` y devuelve el contenido de `personas.valor`. La base se abre en solo lectura. Las instalaciones con `image_modos=2` conservan este modo.

El valor antiguo `image_modos=3` usa la fuente local indicada en `image_source`. Las consultas de RUC al SRI son la única integración HTTP externa. Reinicia el backend después de cambiar la fuente.

> El puerto 8080 suele estar ocupado por otros servicios; por eso el proyecto usa `8090` por defecto. Si lo cambias, actualiza también `frontend/vite.config.ts`.

## 1. Crear los índices de búsqueda

La tabla tiene más de 21 millones de filas. Los índices trigram son necesarios para que el filtrado en vivo sea rápido:

```powershell
cd backend
go run ./src/tools/indexes
```

Esto ejecuta `backend/sql/indexes.sql`, crea la extensión `pg_trgm`, los índices GIN, actualiza las estadísticas con `ANALYZE` y reconstruye la tabla compacta `personas_nombre`. Ejecútalo la primera vez y **después de cada importación**: mientras no se reconstruyan, los índices y la tabla compacta quedan desactualizados.

`personas_nombre` guarda solo `id`, el nombre normalizado, la cédula y la fecha de nacimiento. Las búsquedas por nombre y edad paginan sobre ella y recuperan la ficha completa por clave primaria: el recheck del GIN lee ~2 GB en lugar del heap de 14 GB, que no cabe en caché y provocaba lecturas aleatorias de 10-20 s en frío. La API comprueba que la tabla siga sincronizada (mismo `max(id)` que `personas`) y, si no lo está, usa `personas` automáticamente.

También puedes ejecutar el SQL manualmente con `psql` o pgAdmin:

```powershell
psql -U postgres -d osint2 -f backend/sql/indexes.sql
```

## 2. Levantar el backend

```powershell
cd backend
go run ./src
```

La API queda disponible en `http://localhost:8090`. Para generar un binario:

```powershell
go build -o backend.exe ./src
```

## 3. Levantar el frontend

```powershell
cd frontend
npm install
npm run dev
```

Abre `http://localhost:5173`. En desarrollo y vista previa, Vite reenvía `/api` al backend en `http://localhost:8090`. En producción, sirve el frontend y reenvía `/api/` al backend desde el mismo dominio, antes de aplicar la regla que devuelve `index.html`.

### Rutas del frontend

El enrutado usa `react-router-dom`:

| Ruta | Pantalla | Acceso |
| --- | --- | --- |
| `/` | Consulta de personas | Público. |
| `/unidades-educativas` | Consulta de unidades educativas | Público. |
| `/profile` | Perfil de usuario | Disponible para sesiones ya emitidas. |
| `*` | — | Redirige a `/`. |

> Si publicas `frontend/dist` con un servidor estático, configura el fallback a `index.html` para recargas en rutas como `/persona/{cedula}`.

### Estructura del frontend

```
src/
  api/         Tipos, constantes, filtros y cliente HTTP
  components/  Piezas de UI reutilizables
  context/     Autenticación (provider + hook)
  hooks/       Hooks compartidos
  lib/         Utilidades
  pages/       Búsqueda, fichas de personas y unidades educativas
  styles/      global.css y app.css
```

### Estructura del backend

```
backend/
  src/
    main.go             Punto de entrada del servidor HTTP
    config/             Lectura de variables de entorno
    routes/             Registro de rutas de Gin
    middlewares/        CORS, logs y autenticación JWT
    controllers/        Capa HTTP (perfil, personas, imágenes, RUC, health)
    services/           Lógica de negocio y clientes externos
    models/             Estructuras de datos y contratos JSON
    utils/              Texto, validaciones y archivos
    tools/
      indexes/          Crea los índices y reconstruye personas_nombre
  sql/                  Índices y tabla compacta de nombres
```

## Endpoints

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/auth/profile` | Devuelve nombre y usuario de la sesión autenticada. |
| `GET` | `/api/health` | Estado de la API y de PostgreSQL. |
| `GET` | `/api/personas` | Búsqueda paginada de personas. |
| `GET` | `/api/personas/{cedula}` | Datos adicionales para la ficha rápida, consultados por cédula. |
| `GET` | `/api/personas/{cedula}/familia` | Cédula y nombre de cada hermano o hijo. |
| `GET` | `/api/personas/{cedula}/imagen` | Imagen consultada por cédula en SQLite o desde la ruta local registrada. |
| `GET` | `/api/cedulas/{cedula}/persona` | Ficha completa por cédula exacta. |
| `GET` | `/api/cedulas/{cedula}/imagen` | Imagen de la fuente local configurada. |
| `GET` | `/api/cedulas/{cedula}/ruc` | Indica si la cédula tiene RUC en el SRI (cédula + `001`). |
| `GET` | `/api/cedulas/{cedula}/ruc/informacion` | Información tributaria del contribuyente registrada en el SRI. |
| `GET` | `/api/cedulas/{cedula}/ruc/establecimientos` | Establecimientos registrados para el contribuyente en el SRI. |
Las consultas públicas tienen el prefijo `/api/public/`. Las rutas equivalentes bajo `/api/` requieren un JWT válido emitido anteriormente.

Parámetros de `/api/personas`:

- `cedula`: búsqueda parcial; ignora guiones y espacios.
- `provincia`: código de 2 dígitos (01-24); filtra por los dos primeros dígitos de la cédula.
- `nombre`: búsqueda parcial sin acentos; todas las palabras deben aparecer en el nombre, en cualquier orden. Mayúsculas y tildes son irrelevantes.
- `edad`: edad exacta (`20`) o rango (`17-20`), en años cumplidos a la fecha actual.
- `page`: página, desde `1`.
- `page_size`: resultados por página, entre `1` y `200`.

Ejemplo:

```text
http://localhost:8090/api/personas?nombre=padilla&page=1&page_size=50
```

## Notas de rendimiento

- Los filtros de texto usan `pg_trgm` y comparan contra expresiones normalizadas (`translate(lower(...))`), así que la búsqueda es insensible a mayúsculas y tildes: `JUAN`, `juan`, `JOSÉ` y `jose` devuelven los mismos resultados.
- No se añadió una columna `nombre_busqueda` ni un índice FTS `search_vector`. La expresión indexada `idx_personas_nombre_norm_trgm` ya precalcula el nombre normalizado (equivalente a un `nombre_busqueda`), y un índice FTS solo sirve para palabras completas, no para subcadenas. Medido sobre 1M de filas: GIN FTS ≈18 MB (≈380 MB en 21M) frente a ≈55 MB del trigram (≈1.1 GB), pero no acelera los conteos porque el costo está en leer el heap, y cambiaría el comportamiento de la búsqueda por nombre. Si algún día se quiere búsqueda por palabras con `tsquery`, puede añadirse como índice de expresión (`to_tsvector('simple', translate(...))`), sin reescribir la tabla.
- Índices vigentes sobre `personas`: clave primaria, `cedula`, `(left(cedula,2), id DESC)` y dos GIN trigram (`cedula` y `nombre` normalizado). Se eliminaron los B-tree de `nombre` y `domicilio`, el GIN de `domicilio`, el B-tree booleano de `tiene_imagen`, el índice de `(left(cedula,2), tiene_imagen, id DESC)`, el parcial de imagen y el GIN de `lugar_nacimiento`: no pueden servir las búsquedas por subcadena o quedaron sin uso al quitar esos filtros, y solo ocupaban espacio en caché.
- El filtro `provincia` usa `left(cedula, 2)` junto con el rango `cedula >= '13' AND cedula < '14'`: la primera condición aprovecha el índice `(left(cedula,2), id DESC)` para paginar y la segunda permite contar leyendo solo ese tramo del índice.
- El filtro `edad` se traduce a un rango de fechas de nacimiento sobre `fecha_nacimiento`. El backend normaliza los formatos reales `YYYY-MM-DD` y `DD/MM/YYYY` a texto ISO antes de comparar. Se aplica sobre `personas_nombre` cuando no hay cédula ni provincia, y sobre `personas` en el resto de casos.
- El conteo se ejecuta con `enable_seqscan = off` en una transacción de solo lectura: así el planificador usa los índices y se detiene en las 1.001 filas del límite, en lugar de descartar millones de filas con un recorrido secuencial.
- Ese conteo tiene además un `statement_timeout` local de 3 s: si un término muy común hace que el bitmap del GIN tarde más, se cancela y se devuelve `total_capped: true` en vez de arriesgar el tiempo total de la petición.
- Cuando el plan lo guía la provincia (solo provincia, o provincia + texto de 1-2 caracteres), la consulta de página se ejecuta en una transacción con `random_page_cost = 0.01` para que el planificador prefiera `(left(cedula,2), id DESC)` en lugar del recorrido inverso de la clave primaria, que descartaría millones de filas porque las provincias están agrupadas al principio de los `id`.
- Con texto de 1-2 caracteres el índice GIN no puede extraer un trigrama útil (el patrón no contiene tres caracteres consecutivos que deban aparecer en cualquier posición), así que el conteo se omite y la página se resuelve con `enable_bitmapscan = off` para evitar un bitmap con las 21M de filas. Búsquedas de 1-2 letras poco frecuentes pueden seguir necesitando un recorrido completo: no existe índice que las acelere sin trigramas.
- `plan_cache_mode = force_custom_plan` en el pool: con `LIKE` parametrizado, el plan genérico no puede extraer trigramas y perdería los índices GIN.
- Cuando no hay filtros, el total usa la estimación de `pg_class` (`reltuples`) en lugar de un `count(*)` sobre 21M de filas.
- Para búsquedas amplias, el backend cuenta hasta 1.000 coincidencias y marca `total_capped: true`; el frontend muestra `Más de 1.000`.
- La paginación usa `has_more`, por lo que sigue funcionando aunque el total esté limitado.
- Si la tabla crece mucho, ejecuta `ANALYZE personas;` periódicamente o deja que autovacuum lo haga.
- Ajustes de PostgreSQL aplicados con `ALTER SYSTEM` (en `postgresql.auto.conf`): `effective_cache_size = 12GB`, `work_mem = 64MB`, `maintenance_work_mem = 1GB` y `shared_buffers = 4GB`. Los tres primeros se aplican en caliente; `shared_buffers` requiere reiniciar el servicio (`postgresql-x64-14` o el equipo). En Windows `effective_io_concurrency` debe quedarse en 0.
- La tabla está almacenada en orden de `id` (correlación 0,94), así que los recorridos por la clave primaria leen el disco de forma casi secuencial; por eso conviene conservar ese orden y no reordenar la tabla por nombre.

## Seguridad

El token JWT expira después de 24 horas. Configura un secreto fuerte y no expongas el servicio directamente a Internet sin HTTPS. Las imágenes locales solo se sirven si la ruta registrada está dentro de `image_root`.
