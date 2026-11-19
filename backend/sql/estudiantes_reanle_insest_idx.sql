-- Ejecutar fuera de una transacción para permitir escrituras durante la creación.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_estudiantes_reanle_insest
ON estudiantes ("reanleCodigo", "insestCodigo");
