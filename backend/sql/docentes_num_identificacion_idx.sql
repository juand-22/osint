-- Ejecutar fuera de una transacción.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_docentes_num_identificacion
ON docentes ("numIdentificacion");
