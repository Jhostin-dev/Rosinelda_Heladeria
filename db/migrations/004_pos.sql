CREATE TABLE IF NOT EXISTS pos_payment_details (
  attempt_id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  outcome TEXT NOT NULL CHECK (outcome IN ('approved', 'declined', 'error')),
  method TEXT NOT NULL CHECK (method IN ('cash', 'card', 'transfer')),
  tendered_cents INTEGER,
  change_cents INTEGER,
  transfer_reference TEXT COLLATE NOCASE,
  FOREIGN KEY (attempt_id, order_id, amount_cents, outcome)
    REFERENCES payment_attempts(id, order_id, amount_cents, outcome),
  CHECK (
    (method = 'cash' AND tendered_cents IS NOT NULL AND tendered_cents >= 0 AND transfer_reference IS NULL
       AND ((outcome = 'approved' AND change_cents IS NOT NULL AND change_cents >= 0 AND change_cents = tendered_cents - amount_cents)
          OR (outcome <> 'approved' AND change_cents IS NULL)))
    OR (method = 'card' AND tendered_cents IS NULL AND change_cents IS NULL AND transfer_reference IS NULL)
    OR (method = 'transfer' AND tendered_cents IS NULL AND change_cents IS NULL
       AND transfer_reference IS NOT NULL AND length(transfer_reference) BETWEEN 6 AND 32)
  )
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS pos_approved_transfer_idx
  ON pos_payment_details(transfer_reference) WHERE method = 'transfer' AND outcome = 'approved';

CREATE TABLE IF NOT EXISTS pos_checkout_requests (
  order_id TEXT PRIMARY KEY NOT NULL REFERENCES orders(id),
  fingerprint TEXT NOT NULL CHECK (length(fingerprint) = 64),
  rejection_reason TEXT
) STRICT;
