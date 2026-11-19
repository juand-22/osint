-- Índices para búsqueda en vivo sobre las tablas personas y establecimientos
-- (base osint2). Ejecutar una sola vez con un usuario con permisos sobre la
-- base de datos.
-- Requiere la extensión pg_trgm (incluida en PostgreSQL).
-- Este script reconstruye los índices de texto para mantenerlos alineados
-- con la normalización de acentos usada por el backend.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Índices obsoletos de versiones anteriores: los B-tree sobre nombre y
-- domicilio no pueden resolver LIKE '%texto%', el GIN de domicilio ya no se
-- usa y los índices de imagen/lugar de nacimiento quedaron sin uso al
-- eliminar esos filtros de la aplicación.
DROP INDEX IF EXISTS idx_personas_nombre;
DROP INDEX IF EXISTS idx_personas_domicilio;
DROP INDEX IF EXISTS idx_personas_domicilio_norm_trgm;
DROP INDEX IF EXISTS idx_personas_tiene_imagen;
DROP INDEX IF EXISTS idx_personas_provincia_imagen_id;
DROP INDEX IF EXISTS idx_personas_imagen_true_id;
DROP INDEX IF EXISTS idx_personas_lugar_nacimiento_norm_trgm;

-- Rango de cédula: permite que el conteo por provincia lea solo el tramo
-- necesario (cedula >= '13' AND cedula < '14') en vez de recorrer el índice.
CREATE INDEX IF NOT EXISTS idx_personas_cedula
ON personas USING btree (cedula);

-- Índices para encontrar hermanos e hijos por cédula parental.
CREATE INDEX IF NOT EXISTS idx_personas_cedula_padre
ON personas USING btree (cedula_padre)
WHERE cedula_padre <> '';

CREATE INDEX IF NOT EXISTS idx_personas_cedula_madre
ON personas USING btree (cedula_madre)
WHERE cedula_madre <> '';

-- Provincia = primeros dos dígitos de la cédula. El id DESC evita ordenar
-- todo el rango al paginar los resultados de una provincia.
CREATE INDEX IF NOT EXISTS idx_personas_provincia_id
ON personas USING btree (left(cedula, 2), id DESC);

-- Índices trigram para búsquedas parciales (LIKE '%texto%').
-- Los B-tree sobre nombre/domicilio no sirven para subcadenas.
DROP INDEX IF EXISTS idx_personas_cedula_text_trgm;
DROP INDEX IF EXISTS idx_personas_nombre_norm_trgm;

CREATE INDEX IF NOT EXISTS idx_personas_cedula_text_trgm
ON personas USING gin (
  (COALESCE(cedula::text, '')) gin_trgm_ops
);

CREATE INDEX IF NOT EXISTS idx_personas_nombre_norm_trgm
ON personas USING gin (
  (translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy')) gin_trgm_ops
);

-- Índice trigram para filtrar establecimientos por nombre de institución con
-- la misma normalización de acentos que usa la búsqueda de personas.
CREATE INDEX IF NOT EXISTS idx_establecimientos_nombre_norm_trgm
ON establecimientos USING gin (
  (translate(lower(COALESCE("insInstitucion_inDescripcion", '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy')) gin_trgm_ops
);

-- Las fechas reales aparecen como YYYY-MM-DD o DD/MM/YYYY. El índice usa
-- la misma expresión normalizada que consulta el backend.
DROP INDEX IF EXISTS idx_personas_fecha_nacimiento_norm_id;
CREATE INDEX idx_personas_fecha_nacimiento_norm_id
ON personas USING btree (
  (
    CASE
      WHEN length(btrim(fecha_nacimiento)) = 10
       AND substr(btrim(fecha_nacimiento), 5, 1) = '-' THEN substr(btrim(fecha_nacimiento), 1, 10)
      WHEN length(btrim(fecha_nacimiento)) = 10
       AND substr(btrim(fecha_nacimiento), 3, 1) = '/'
       AND substr(btrim(fecha_nacimiento), 6, 1) = '/' THEN
        substr(btrim(fecha_nacimiento), 7, 4) || '-' ||
        substr(btrim(fecha_nacimiento), 4, 2) || '-' ||
        substr(btrim(fecha_nacimiento), 1, 2)
      ELSE ''
    END
  ),
  id DESC
);

ANALYZE personas;
ANALYZE establecimientos;
