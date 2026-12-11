CREATE TABLE IF NOT EXISTS staff_users (
  id TEXT PRIMARY KEY NOT NULL,
  auth_subject TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'cashier')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY NOT NULL,
  account_code TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS tax_rates (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  rate_bps INTEGER NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  effective_from TEXT NOT NULL,
  effective_until TEXT CHECK (effective_until > effective_from),
  UNIQUE (id, rate_bps),
  UNIQUE (effective_from)
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS tax_rates_open_idx ON tax_rates((1)) WHERE effective_until IS NULL;

CREATE TABLE IF NOT EXISTS product_price_history (
  product_id TEXT NOT NULL REFERENCES products(id),
  valid_from TEXT NOT NULL,
  valid_until TEXT CHECK (valid_until > valid_from),
  price_cents INTEGER NOT NULL CHECK (price_cents BETWEEN 0 AND 1000000),
  PRIMARY KEY (product_id, valid_from)
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS product_price_open_idx
  ON product_price_history(product_id) WHERE valid_until IS NULL;

CREATE TABLE IF NOT EXISTS product_gallery_images (
  product_id TEXT NOT NULL REFERENCES products(id),
  position INTEGER NOT NULL CHECK (position >= 1),
  src TEXT NOT NULL,
  alt TEXT NOT NULL,
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  PRIMARY KEY (product_id, position),
  UNIQUE (product_id, src)
) STRICT;

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY NOT NULL,
  checkout_key TEXT NOT NULL UNIQUE,
  cart_id TEXT UNIQUE REFERENCES carts(id),
  customer_id TEXT REFERENCES customers(id),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'void')),
  tax_rate_id TEXT NOT NULL,
  tax_bps INTEGER NOT NULL CHECK (tax_bps BETWEEN 0 AND 10000),
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents BETWEEN 0 AND 100000000000),
  discount_cents INTEGER NOT NULL CHECK (discount_cents BETWEEN 0 AND subtotal_cents),
  tax_cents INTEGER NOT NULL CHECK (tax_cents = ((subtotal_cents - discount_cents) * tax_bps + 5000) / 10000),
  total_cents INTEGER NOT NULL CHECK (total_cents = subtotal_cents - discount_cents + tax_cents),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tax_rate_id, tax_bps) REFERENCES tax_rates(id, rate_bps),
  UNIQUE (id, total_cents),
  UNIQUE (id, customer_id)
) STRICT;

CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id, created_at);
CREATE INDEX IF NOT EXISTS orders_staff_idx ON orders(staff_id, created_at);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status, created_at);

CREATE TABLE IF NOT EXISTS order_items (
  order_id TEXT NOT NULL REFERENCES orders(id),
  line_no INTEGER NOT NULL CHECK (line_no > 0),
  product_id TEXT REFERENCES products(id),
  configuration TEXT,
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents BETWEEN 0 AND 14000000),
  line_subtotal_cents INTEGER GENERATED ALWAYS AS (quantity * unit_price_cents) STORED,
  CHECK ((product_id IS NULL) <> (configuration IS NULL)),
  CHECK (configuration IS NULL OR (json_valid(configuration) AND json_type(configuration) = 'array')),
  PRIMARY KEY (order_id, line_no)
) STRICT;

CREATE TABLE IF NOT EXISTS order_item_recipes (
  order_id TEXT NOT NULL,
  line_no INTEGER NOT NULL,
  recipe_id TEXT NOT NULL REFERENCES recipes(id),
  portions_per_unit INTEGER NOT NULL CHECK (portions_per_unit > 0),
  FOREIGN KEY (order_id, line_no) REFERENCES order_items(order_id, line_no),
  PRIMARY KEY (order_id, line_no, recipe_id)
) STRICT;

CREATE TABLE IF NOT EXISTS payment_attempts (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL,
  request_key TEXT NOT NULL UNIQUE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  outcome TEXT NOT NULL CHECK (outcome IN ('approved', 'declined', 'error')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id, amount_cents) REFERENCES orders(id, total_cents),
  UNIQUE (id, order_id, amount_cents, outcome)
) STRICT;

CREATE INDEX IF NOT EXISTS attempts_order_idx ON payment_attempts(order_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS attempts_approved_idx ON payment_attempts(order_id) WHERE outcome = 'approved';

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL UNIQUE,
  attempt_id TEXT NOT NULL UNIQUE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  method TEXT NOT NULL CHECK (method IN ('simulated_cash', 'simulated_card')),
  outcome TEXT NOT NULL DEFAULT 'approved' CHECK (outcome = 'approved'),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (attempt_id, order_id, amount_cents, outcome) REFERENCES payment_attempts(id, order_id, amount_cents, outcome),
  UNIQUE (order_id, amount_cents)
) STRICT;

CREATE TABLE IF NOT EXISTS invoice_series (
  code TEXT PRIMARY KEY NOT NULL,
  next_number INTEGER NOT NULL DEFAULT 1 CHECK (next_number > 0)
) STRICT;

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL UNIQUE,
  series_code TEXT NOT NULL REFERENCES invoice_series(code),
  number INTEGER NOT NULL CHECK (number > 0),
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id, total_cents) REFERENCES payments(order_id, amount_cents),
  UNIQUE (series_code, number)
) STRICT;

CREATE TABLE IF NOT EXISTS invoice_voids (
  invoice_id TEXT PRIMARY KEY NOT NULL REFERENCES invoices(id),
  request_key TEXT NOT NULL UNIQUE,
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  voided_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
