-- Marca explícita de una instalación de demostración aislada.
-- Las demos automáticas exigen esta marca en la base, además de las banderas
-- privadas y un host Turso de demostración. Una base comercial no debe tenerla.

CREATE TABLE IF NOT EXISTS environment_markers (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
