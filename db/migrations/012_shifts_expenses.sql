CREATE TABLE IF NOT EXISTS cash_shifts (
  id TEXT PRIMARY KEY NOT NULL,
  open_key TEXT NOT NULL UNIQUE,
  close_key TEXT UNIQUE,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
  opening_cash_cents INTEGER NOT NULL CHECK (opening_cash_cents >= 0),
  expected_cash_cents INTEGER,
  counted_cash_cents INTEGER CHECK (counted_cash_cents IS NULL OR counted_cash_cents >= 0),
  difference_cents INTEGER,
  notes TEXT,
  opened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at TEXT,
  closed_by TEXT REFERENCES staff_users(id),
  CHECK (
    (status = 'open' AND closed_at IS NULL AND closed_by IS NULL AND close_key IS NULL
      AND expected_cash_cents IS NULL AND counted_cash_cents IS NULL AND difference_cents IS NULL)
    OR (status = 'closed' AND closed_at IS NOT NULL AND closed_by IS NOT NULL AND close_key IS NOT NULL
      AND expected_cash_cents IS NOT NULL AND counted_cash_cents IS NOT NULL
      AND difference_cents = counted_cash_cents - expected_cash_cents)
  )
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS cash_shifts_open_idx
  ON cash_shifts(branch_id, staff_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS cash_shifts_branch_idx
  ON cash_shifts(branch_id, opened_at);
CREATE INDEX IF NOT EXISTS cash_shifts_staff_idx
  ON cash_shifts(staff_id, opened_at);

CREATE TABLE IF NOT EXISTS cash_shift_events (
  id TEXT PRIMARY KEY NOT NULL,
  shift_id TEXT NOT NULL REFERENCES cash_shifts(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('opened', 'closed')),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  request_key TEXT NOT NULL UNIQUE,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS cash_shift_events_shift_idx
  ON cash_shift_events(shift_id, created_at);

ALTER TABLE orders ADD COLUMN shift_id TEXT REFERENCES cash_shifts(id);
CREATE INDEX IF NOT EXISTS orders_shift_idx ON orders(shift_id, status, created_at);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY NOT NULL,
  expense_key TEXT NOT NULL UNIQUE,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  category TEXT NOT NULL CHECK (length(trim(category)) BETWEEN 2 AND 40),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 3 AND 200),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'card', 'transfer')),
  expense_date TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES staff_users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'void')),
  void_reason TEXT,
  voided_by TEXT REFERENCES staff_users(id),
  voided_at TEXT,
  CHECK (
    (status = 'active' AND void_reason IS NULL AND voided_by IS NULL AND voided_at IS NULL)
    OR (status = 'void' AND void_reason IS NOT NULL AND voided_by IS NOT NULL AND voided_at IS NOT NULL)
  )
) STRICT;

CREATE INDEX IF NOT EXISTS expenses_branch_idx
  ON expenses(branch_id, expense_date, status);
CREATE INDEX IF NOT EXISTS expenses_date_idx
  ON expenses(expense_date, status);

CREATE TABLE IF NOT EXISTS expense_audit_events (
  id TEXT PRIMARY KEY NOT NULL,
  expense_id TEXT NOT NULL REFERENCES expenses(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'voided')),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  request_key TEXT NOT NULL UNIQUE,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS expense_audit_expense_idx
  ON expense_audit_events(expense_id, created_at);
