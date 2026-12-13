-- Rol operativo de cocina sobre el rol base de personal.
-- `role` conserva la restricción histórica admin/cashier para no reconstruir una
-- tabla con muchas referencias. `job_role='kitchen'` identifica al personal de
-- cocina y el servidor deriva el rol efectivo con COALESCE(job_role, role).
-- Migración aditiva y reversible por forward-fix.

ALTER TABLE staff_users ADD COLUMN job_role TEXT
  CHECK (job_role IS NULL OR job_role IN ('admin', 'cashier', 'kitchen'));

CREATE INDEX IF NOT EXISTS staff_users_job_role_idx
  ON staff_users(job_role) WHERE job_role IS NOT NULL;
