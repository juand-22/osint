BEGIN;
SET LOCAL enable_seqscan = off;
SET LOCAL enable_indexscan = off;
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, nombre
FROM personas
WHERE translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%juan%'
  AND translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%david%'
ORDER BY id DESC
LIMIT 51;
ROLLBACK;
