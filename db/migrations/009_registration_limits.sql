CREATE TABLE IF NOT EXISTS customer_registration_attempts (
  id TEXT PRIMARY KEY NOT NULL,
  email_hash TEXT NOT NULL,
  ip_hash TEXT,
  successful INTEGER NOT NULL CHECK (successful IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS customer_registration_ip_idx
  ON customer_registration_attempts(ip_hash, created_at);
CREATE INDEX IF NOT EXISTS customer_registration_email_idx
  ON customer_registration_attempts(email_hash, created_at);
