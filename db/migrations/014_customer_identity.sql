ALTER TABLE customer_accounts ADD COLUMN identity_digest TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS customer_identity_unique ON customer_accounts(identity_digest) WHERE identity_digest IS NOT NULL;
CREATE TABLE IF NOT EXISTS customer_identity_lookups (id INTEGER PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff_users(id), branch_id TEXT NOT NULL REFERENCES branches(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS customer_identity_lookup_limit ON customer_identity_lookups(staff_id,created_at);
