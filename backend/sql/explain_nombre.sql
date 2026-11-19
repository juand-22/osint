\timing on
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, nombre
FROM personas
WHERE translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%juan%'
  AND translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%david%'
ORDER BY id DESC
LIMIT 51;

BEGIN;
SET LOCAL enable_seqscan = off;
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM (
  SELECT 1 FROM personas
  WHERE translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%juan%'
    AND translate(lower(COALESCE(nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöüðçý', 'aeiouunaeiouaeiouaeiouncy') LIKE '%david%'
  LIMIT 1001
) AS limited;
ROLLBACK;
