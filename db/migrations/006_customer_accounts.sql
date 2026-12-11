CREATE TABLE IF NOT EXISTS customer_accounts (
  customer_id TEXT PRIMARY KEY NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 2 AND 80),
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at TEXT
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS customer_accounts_email_idx ON customer_accounts(email);

CREATE TABLE IF NOT EXISTS customer_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS customer_sessions_customer_idx ON customer_sessions(customer_id, expires_at);
CREATE INDEX IF NOT EXISTS customer_sessions_expiry_idx ON customer_sessions(expires_at);

CREATE TABLE IF NOT EXISTS customer_login_attempts (
  id TEXT PRIMARY KEY NOT NULL,
  email_hash TEXT NOT NULL,
  ip_hash TEXT,
  successful INTEGER NOT NULL CHECK (successful IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS customer_login_attempts_email_idx ON customer_login_attempts(email_hash, created_at);
CREATE INDEX IF NOT EXISTS customer_login_attempts_ip_idx ON customer_login_attempts(ip_hash, created_at);
