CREATE TABLE IF NOT EXISTS public_orders (
  id TEXT PRIMARY KEY NOT NULL,
  order_key TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  customer_id TEXT REFERENCES customers(id),
  guest_name TEXT,
  guest_email TEXT,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  fulfillment TEXT NOT NULL CHECK (fulfillment IN ('pickup', 'delivery')),
  delivery_note TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready', 'delivered', 'cancelled')),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('card', 'cash')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('authorized', 'pending')),
  tax_bps INTEGER NOT NULL CHECK (tax_bps BETWEEN 0 AND 10000),
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  discount_cents INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents = 0),
  tax_cents INTEGER NOT NULL CHECK (tax_cents = ((subtotal_cents - discount_cents) * tax_bps + 5000) / 10000),
  total_cents INTEGER NOT NULL CHECK (total_cents = subtotal_cents - discount_cents + tax_cents),
  inventory_state TEXT NOT NULL DEFAULT 'none' CHECK (inventory_state IN ('none', 'consumed', 'released')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  confirmed_at TEXT,
  ready_at TEXT,
  delivered_at TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT,
  UNIQUE (id, total_cents),
  CHECK (customer_id IS NOT NULL OR (guest_name IS NOT NULL AND length(trim(guest_name)) > 0)),
  CHECK ((fulfillment = 'delivery' AND delivery_note IS NOT NULL AND length(trim(delivery_note)) >= 8) OR fulfillment = 'pickup'),
  CHECK ((payment_method = 'card' AND payment_status = 'authorized') OR (payment_method = 'cash' AND payment_status = 'pending'))
) STRICT;

CREATE INDEX IF NOT EXISTS public_orders_branch_idx ON public_orders(branch_id, status, created_at);
CREATE INDEX IF NOT EXISTS public_orders_customer_idx ON public_orders(customer_id, created_at);
CREATE INDEX IF NOT EXISTS public_orders_status_idx ON public_orders(status, created_at);

CREATE TABLE IF NOT EXISTS public_order_items (
  order_id TEXT NOT NULL REFERENCES public_orders(id),
  line_no INTEGER NOT NULL CHECK (line_no > 0),
  product_id TEXT REFERENCES products(id),
  configuration TEXT CHECK (configuration IS NULL OR json_valid(configuration)),
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents BETWEEN 0 AND 14000000),
  line_subtotal_cents INTEGER GENERATED ALWAYS AS (quantity * unit_price_cents) STORED,
  CHECK ((product_id IS NULL) <> (configuration IS NULL)),
  CHECK (configuration IS NULL OR (json_valid(configuration) AND json_type(configuration) = 'array')),
  PRIMARY KEY (order_id, line_no)
) STRICT;

CREATE TABLE IF NOT EXISTS public_order_item_recipes (
  order_id TEXT NOT NULL,
  line_no INTEGER NOT NULL,
  recipe_id TEXT NOT NULL REFERENCES recipes(id),
  portions_per_unit INTEGER NOT NULL CHECK (portions_per_unit > 0),
  FOREIGN KEY (order_id, line_no) REFERENCES public_order_items(order_id, line_no),
  PRIMARY KEY (order_id, line_no, recipe_id)
) STRICT;

CREATE TABLE IF NOT EXISTS public_order_payments (
  order_id TEXT PRIMARY KEY NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  method TEXT NOT NULL CHECK (method IN ('card', 'cash')),
  status TEXT NOT NULL CHECK (status IN ('authorized', 'pending')),
  reference TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id, amount_cents) REFERENCES public_orders(id, total_cents)
) STRICT;

CREATE TABLE IF NOT EXISTS public_order_stock_movements (
  order_id TEXT NOT NULL REFERENCES public_orders(id),
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  movement_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('consume', 'release')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  FOREIGN KEY (movement_id, ingredient_id) REFERENCES stock_movements(id, ingredient_id),
  PRIMARY KEY (order_id, ingredient_id, kind)
) STRICT;

CREATE TABLE IF NOT EXISTS public_order_events (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES public_orders(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'confirmed', 'preparing', 'ready', 'delivered', 'cancelled', 'payment')),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('customer', 'staff', 'system')),
  actor_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS public_order_events_order_idx ON public_order_events(order_id, created_at);
