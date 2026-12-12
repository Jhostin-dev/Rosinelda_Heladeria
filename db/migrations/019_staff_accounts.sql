-- Cuentas individuales de personal, credenciales y auditoría.
-- Migración aditiva: los códigos de personal existentes siguen funcionando
-- hasta que el propietario desactive STAFF_CODE_LOGIN.

CREATE TABLE IF NOT EXISTS staff_accounts (
  staff_id TEXT PRIMARY KEY NOT NULL REFERENCES staff_users(id),
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 2 AND 80),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at TEXT,
  password_changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS staff_accounts_email_idx ON staff_accounts(email COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS staff_accounts_username_idx ON staff_accounts(username COLLATE NOCASE);

ALTER TABLE staff_login_attempts ADD COLUMN identifier_hash TEXT;
CREATE INDEX IF NOT EXISTS staff_login_attempts_identifier_idx
  ON staff_login_attempts(identifier_hash, outcome, created_at);

CREATE TABLE IF NOT EXISTS staff_account_audit (
  id TEXT PRIMARY KEY NOT NULL,
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'password_reset', 'deactivated', 'reactivated')),
  actor_id TEXT REFERENCES staff_users(id),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS staff_account_audit_staff_idx
  ON staff_account_audit(staff_id, created_at);
