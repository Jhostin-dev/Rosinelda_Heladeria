-- Sesiones de personal revocables y límite de intentos de acceso.
-- La cookie contiene un token aleatorio y la base solo conserva su hash SHA-256.

CREATE TABLE IF NOT EXISTS staff_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  CHECK (revoked_at IS NULL OR revoked_at >= created_at)
) STRICT;

CREATE INDEX IF NOT EXISTS staff_sessions_token_idx ON staff_sessions(token_hash, expires_at);
CREATE INDEX IF NOT EXISTS staff_sessions_staff_idx ON staff_sessions(staff_id, expires_at);

CREATE TABLE IF NOT EXISTS staff_login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_hash TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('failed', 'success')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS staff_login_attempts_ip_idx
  ON staff_login_attempts(ip_hash, outcome, created_at);
