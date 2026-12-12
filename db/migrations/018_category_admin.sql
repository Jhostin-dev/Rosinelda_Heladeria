-- Administración de categorías con historial de cambios.

CREATE TABLE IF NOT EXISTS admin_category_changes (
  revision INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id TEXT NOT NULL REFERENCES categories(id),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS admin_category_changes_category_idx
  ON admin_category_changes(category_id, revision DESC);
