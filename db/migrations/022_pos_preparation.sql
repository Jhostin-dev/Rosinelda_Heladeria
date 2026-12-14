-- La preparación es opcional. Los productos anteriores conservan la entrega directa.
ALTER TABLE products ADD COLUMN requires_preparation INTEGER NOT NULL DEFAULT 0
  CHECK (requires_preparation IN (0,1));

CREATE TABLE pos_preparation (
  order_id TEXT PRIMARY KEY NOT NULL REFERENCES orders(id),
  status TEXT NOT NULL CHECK (status IN ('confirmed','preparing','ready','delivered','cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX pos_preparation_status ON pos_preparation(status,created_at);

CREATE TABLE pos_preparation_items (
  order_id TEXT NOT NULL REFERENCES pos_preparation(order_id),
  line_no INTEGER NOT NULL,
  PRIMARY KEY(order_id,line_no),
  FOREIGN KEY(order_id,line_no) REFERENCES order_items(order_id,line_no)
) STRICT;

CREATE TABLE pos_preparation_events (
  order_id TEXT NOT NULL REFERENCES pos_preparation(order_id),
  status TEXT NOT NULL CHECK (status IN ('confirmed','preparing','ready','delivered','cancelled')),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(order_id,status)
) STRICT;
