-- Ejecutar fuera de una transacción.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notas_mat_codigo ON notas ("matCodigo");
