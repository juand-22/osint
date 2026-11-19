\timing on
-- ¿Hay filas con ð? (muestra del 2%)
SELECT count(*) AS con_eth
FROM (SELECT nombre FROM personas TABLESAMPLE SYSTEM (2)) s
WHERE nombre LIKE '%ð%';

-- Búsqueda rara: plan actual (ORDER BY id DESC)
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, nombre
FROM personas
WHERE translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%henry%'
  AND translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%daniel%'
ORDER BY id DESC
LIMIT 51;

-- Misma búsqueda forzando bitmap GIN
BEGIN;
SET LOCAL enable_seqscan = off;
SET LOCAL enable_indexscan = off;
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, nombre
FROM personas
WHERE translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%henry%'
  AND translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%daniel%'
ORDER BY id DESC
LIMIT 51;
ROLLBACK;
