\encoding UTF8
\set ON_ERROR_STOP on

-- Reconstruye la tabla compacta que usan las búsquedas por nombre.
-- Equivale al paso final de `go run ./src/tools/indexes`; ejecútalo después de
-- cada importación si prefieres hacerlo a mano con psql.
--
-- La cadena de normalización debe coincidir exactamente con AccentFrom/AccentTo
-- de backend/src/utils/text.go (el runner de Go la genera desde esas constantes).
SET work_mem = '1024MB';
SET maintenance_work_mem = '1GB';

-- El meta se vacía primero: mientras dure la reconstrucción la API detecta que
-- la tabla no está sincronizada y usa personas, en lugar de leer datos a medias.
CREATE TABLE IF NOT EXISTS personas_nombre_meta (max_id bigint, filas bigint);
TRUNCATE personas_nombre_meta;
ALTER TABLE personas_nombre_meta
  ADD COLUMN IF NOT EXISTS fecha_normalizada boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS personas_nombre (
  id               bigint NOT NULL,
  nombre_norm      text   NOT NULL,
  cedula           text   NOT NULL,
  fecha_nacimiento text   NOT NULL DEFAULT ''
);

-- Instalaciones anteriores no tienen la fecha: se agrega sin reescribir.
ALTER TABLE personas_nombre
  ADD COLUMN IF NOT EXISTS fecha_nacimiento text NOT NULL DEFAULT '';

DROP INDEX IF EXISTS personas_nombre_trgm;
DROP INDEX IF EXISTS personas_nombre_id;
DROP INDEX IF EXISTS personas_nombre_fecha_id;
TRUNCATE personas_nombre;

INSERT INTO personas_nombre (id, nombre_norm, cedula, fecha_nacimiento)
SELECT
  id,
  translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy'),
  COALESCE(cedula::text, ''),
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
ORDER BY id;

CREATE INDEX personas_nombre_trgm
ON personas_nombre USING gin (nombre_norm gin_trgm_ops);

-- La tabla se inserta ordenada por id: este índice permite recorrerla hacia
-- atrás y detenerse en las primeras coincidencias sin leer todo el bitmap.
CREATE INDEX personas_nombre_id
ON personas_nombre USING btree (id);

-- Índice de fechas: los conteos por edad leen solo el tramo pedido en lugar
-- de recorrer la tabla completa.
CREATE INDEX personas_nombre_fecha_id
ON personas_nombre USING btree (fecha_nacimiento, id);

ANALYZE personas_nombre;

INSERT INTO personas_nombre_meta (max_id, filas, fecha_normalizada)
SELECT max(id),
       GREATEST((SELECT reltuples FROM pg_class WHERE oid = 'public.personas_nombre'::regclass), 0)::bigint,
       true
FROM personas;
