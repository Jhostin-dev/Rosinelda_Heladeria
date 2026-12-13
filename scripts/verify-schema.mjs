import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

const db = openDatabase();
if (!db) throw new Error("La verificación requiere Turso Cloud.");

const runId = "verify-" + randomUUID();
const staff = runId + "-staff";
const customer = runId + "-customer";
const rate = runId + "-iva";
const series = runId + "-serie";
const orderId = runId + "-order";
const secondOrder = runId + "-order2";
const approval = runId + "-approval";
const declined = runId + "-declined";
const invoice = runId + "-invoice";
const earn = runId + "-earn";
const reward = runId + "-reward";
const amount = 374;
let check = "esquema y seed";
const verified = [];

try {
  const { rows: objects } = await db.execute("SELECT type, name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name");
  const { rows: migrations } = await db.execute("SELECT name FROM schema_migrations ORDER BY name");
  assert(migrations.some((migration) => migration.name === "003_promotions_loyalty_audit.sql"));
  assert(migrations.some((migration) => migration.name === "005_branches.sql"));
  assert(migrations.some((migration) => migration.name === "006_customer_accounts.sql"));
  assert(migrations.some((migration) => migration.name === "007_loyalty_redemption.sql"));
  assert(migrations.some((migration) => migration.name === "008_public_checkout.sql"));
  assert(migrations.some((migration) => migration.name === "009_registration_limits.sql"));
  assert(migrations.some((migration) => migration.name === "010_public_order_loyalty.sql"));
  assert(migrations.some((migration) => migration.name === "011_branch_sales.sql"));
  assert(migrations.some((migration) => migration.name === "012_shifts_expenses.sql"));
  const names = new Set(objects.map((object) => object.name));
  for (const table of ["cash_shifts", "cash_shift_events", "expenses", "expense_audit_events"]) {
    assert(names.has(table), "Falta la tabla " + table);
  }
  const { rows: branchColumn } = await db.execute("SELECT name FROM pragma_table_info('orders') WHERE name = 'branch_id'");
  assert.equal(branchColumn.length, 1);
  const { rows: broken } = await db.execute("PRAGMA foreign_key_check");
  assert.equal(broken.length, 0);
  const { rows: [seed] } = await db.execute(`SELECT
    (SELECT COUNT(*) FROM products WHERE id = 'demo-copa-rosinelda' AND active = 1 AND featured = 1 AND is_demo = 1) AS products,
    (SELECT COUNT(*) FROM builder_options WHERE id IN ('demo-copa','demo-cono','demo-vainilla','demo-chocolate','demo-fresa','demo-chispas','demo-salsa') AND is_demo = 1 AND active = 1) AS options,
    (SELECT COUNT(*) FROM recipes WHERE id IN ('demo-rec-copa','demo-rec-cono','demo-rec-vainilla','demo-rec-chocolate','demo-rec-fresa','demo-rec-chispas','demo-rec-salsa','demo-rec-producto')) AS recipes,
    (SELECT COUNT(*) FROM recipe_items WHERE recipe_id IN ('demo-rec-copa','demo-rec-cono','demo-rec-vainilla','demo-rec-chocolate','demo-rec-fresa','demo-rec-chispas','demo-rec-salsa','demo-rec-producto')) AS recipe_items,
    (SELECT COUNT(*) FROM product_price_history WHERE product_id = 'demo-copa-rosinelda') AS historical_prices,
    (SELECT COUNT(*) FROM stock_movements WHERE id LIKE 'demo-opening-%') AS opening_movements,
    (SELECT COUNT(*) FROM stock_movements WHERE id LIKE 'demo-l2-opening-%') AS opening_movements_l2,
    (SELECT COUNT(*) FROM customer_accounts WHERE customer_id = 'demo-pos-cliente' AND email = 'cliente@demo.rosinelda') AS customer_accounts,
    (SELECT COUNT(*) FROM loyalty_rewards WHERE id = 'demo-recompensa-helado' AND points_required = 10) AS loyalty_rewards`);
  assert.deepEqual({ ...seed }, { products: 1, options: 7, recipes: 8, recipe_items: 10, historical_prices: 1, opening_movements: 7, opening_movements_l2: 7, customer_accounts: 1, loyalty_rewards: 1 });

  const { rows: [combo] } = await db.execute(`SELECT SUM(o.price_cents) AS cents, COUNT(*) AS recipes
    FROM builder_options o JOIN recipe_items r ON r.recipe_id = o.recipe_id
    WHERE o.active = 1 AND o.id IN ('demo-copa', 'demo-vainilla', 'demo-chispas')`);
  assert.deepEqual({ ...combo }, { cents: 325, recipes: 3 });

  const tx = await db.transaction("write");
  const exec = (sql, args = []) => tx.execute({ sql, args });
  const rejects = async (label, sql, args) => {
    check = label;
    await assert.rejects(() => exec(sql, args), (error) => /CONSTRAINT/.test(error.code ?? "") ||
      /constraint failed|cannot store .* value/i.test(error.message));
    verified.push(label);
  };

  try {
    check = "claves foráneas dentro de transacción";
    const fk = await exec("PRAGMA foreign_keys");
    assert.equal(Number(fk.rows[0].foreign_keys), 1);

    const addStaff = "INSERT INTO staff_users (id, auth_subject, role) VALUES (?, ?, ?)";
    await exec(addStaff, [staff, staff, "cashier"]);
    await exec("INSERT INTO staff_users (id, auth_subject, role, job_role) VALUES (?, ?, 'cashier', 'kitchen')", [staff + "-kitchen", staff + "-kitchen"]);
    await rejects("rol inválido", addStaff, [staff + "-x", staff + "-x", "guest"]);
    await rejects("rol operativo inválido", "INSERT INTO staff_users (id, auth_subject, role, job_role) VALUES (?, ?, 'cashier', 'guest')", [staff + "-y", staff + "-y"]);
    await exec("INSERT INTO customers (id, account_code) VALUES (?, ?)", [customer, customer]);
    const account = "INSERT INTO customer_accounts(customer_id,email,display_name,password_hash) VALUES (?,?,?,?)";
    await exec(account, [customer, "verify-client@demo.rosinelda", "Cliente de verificación", "scrypt$demo"]);
    await exec("INSERT INTO customers (id, account_code) VALUES (?, ?)", [customer + "-dup", customer + "-dup"]);
    await rejects("correo de cliente duplicado", account, [customer + "-dup", "VERIFY-CLIENT@demo.rosinelda", "Otro cliente", "scrypt$demo"]);
    await exec("INSERT INTO customers (id, account_code) VALUES (?, ?)", [customer + "-blank", customer + "-blank"]);
    await rejects("nombre de cliente vacío", account, [customer + "-blank", "verify-blank@demo.rosinelda", " ", "scrypt$demo"]);
    const session = "INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES (?,?,?)";
    await exec(session, ["c".repeat(64), customer, "9999-12-31T00:00:00Z"]);
    await rejects("sesión de cliente duplicada", session, ["c".repeat(64), customer, "9999-12-31T00:00:00Z"]);
    const registrationAttempt = "INSERT INTO customer_registration_attempts(id,email_hash,ip_hash,successful) VALUES (?,?,?,1)";
    await exec(registrationAttempt, [runId + "-registration", "email-hash", "ip-hash"]);
    await rejects("intento de registro duplicado", registrationAttempt, [runId + "-registration", "email-hash", "ip-hash"]);
    const shift = `INSERT INTO cash_shifts(id,open_key,branch_id,staff_id,status,opening_cash_cents)
      VALUES (?,?,'demo-local-1',?,'open',1000)`;
    await exec(shift, [runId + "-shift", runId + "-shift", staff]);
    await rejects("turno abierto duplicado", shift, [runId + "-shift2", runId + "-shift2", staff]);
    const expense = `INSERT INTO expenses(id,expense_key,branch_id,category,description,amount_cents,payment_method,expense_date,created_by)
      VALUES (?,?,'demo-local-1','Prueba','Gasto de prueba',100,'cash',date('now'),?)`;
    await exec(expense, [runId + "-expense", runId + "-expense", staff]);
    await rejects("gasto duplicado", expense, [runId + "-expense2", runId + "-expense", staff]);
    const redemptionRequest = `INSERT INTO loyalty_redemption_requests
      (id,code,request_key,customer_id,reward_id,reward_cost,branch_id,status)
      VALUES (?,?,?,?,?,?,?,'pending')`;
    await exec(redemptionRequest, [runId + "-request", "REC-VERIFY1", runId + "-request", customer, "demo-recompensa-helado", 10, "demo-local-1"]);
    await rejects("solicitud de canje pendiente duplicada", redemptionRequest,
      [runId + "-request2", "REC-VERIFY2", runId + "-request2", customer, "demo-recompensa-helado", 10, "demo-local-1"]);
    const redemption = `INSERT INTO loyalty_redemptions
      (id,request_id,confirmation_key,customer_id,reward_id,reward_cost,branch_id,staff_id)
      VALUES (?,?,?,?,?,?,?,?)`;
    await exec(redemption, [runId + "-redemption", runId + "-request", runId + "-confirm", customer, "demo-recompensa-helado", 10, "demo-local-1", staff]);
    await rejects("canje duplicado de la misma solicitud", redemption,
      [runId + "-redemption2", runId + "-request", runId + "-confirm2", customer, "demo-recompensa-helado", 10, "demo-local-1", staff]);
    await exec("INSERT INTO tax_rates (id, name, rate_bps, effective_from, effective_until) VALUES (?, ?, 1500, ?, ?)",
      [rate, "IVA ficticio de verificación", new Date().toISOString(), "9999-12-31T00:00:00Z"]);
    await exec("INSERT INTO invoice_series(code) VALUES (?)", [series]);

    await rejects("categoría inexistente",
      "INSERT INTO products (id, category_id, name, description, price_cents) VALUES (?, ?, 'Prueba', '', 10)", [runId, runId]);
    await rejects("centavos fraccionarios",
      "INSERT INTO product_price_history (product_id, valid_from, valid_until, price_cents) VALUES ('demo-copa-rosinelda', ?, '9999-12-31', 12.5)", [runId]);

    const addOrder = `INSERT INTO orders (id, checkout_key, staff_id, customer_id, status, tax_rate_id, tax_bps, subtotal_cents, discount_cents, tax_cents, total_cents)
      VALUES (?, ?, ?, ?, 'pending', ?, 1500, 325, 0, ?, ?)`;
    const orderArgs = (id, key, tax = 49, total = amount) => [id, key, staff, customer, rate, tax, total];
    await rejects("IVA incoherente", addOrder, orderArgs(runId, runId, 48, 373));
    await exec(addOrder, orderArgs(orderId, orderId));
    await exec(addOrder, orderArgs(secondOrder, secondOrder));
    await rejects("checkout repetido", addOrder, orderArgs(runId, orderId));

    check = "detalle de pedido y sus tres recetas";
    await exec(`INSERT INTO order_items (order_id, line_no, configuration, name, quantity, unit_price_cents)
      VALUES (?, 1, '["demo-copa","demo-vainilla","demo-chispas"]', 'Helado de prueba', 1, 325)`, [orderId]);
    for (const recipe of ["demo-rec-copa", "demo-rec-vainilla", "demo-rec-chispas"]) {
      await exec("INSERT INTO order_item_recipes VALUES (?, 1, ?, 1)", [orderId, recipe]);
    }

    const attempt = "INSERT INTO payment_attempts (id, order_id, request_key, amount_cents, outcome) VALUES (?, ?, ?, ?, ?)";
    await exec(attempt, [declined, orderId, declined, amount, "declined"]);
    await rejects("importe de intento distinto del pedido", attempt, [runId, orderId, runId, 1, "declined"]);
    await rejects("intento repetido", attempt, [runId, orderId, declined, amount, "declined"]);
    const pay = "INSERT INTO payments (id, order_id, attempt_id, amount_cents, method) VALUES (?, ?, ?, ?, 'simulated_cash')";
    await rejects("pago basado en intento rechazado", pay, [runId, orderId, declined, amount]);
    await exec(attempt, [approval, orderId, approval, amount, "approved"]);
    await rejects("segundo intento aprobado", attempt, [runId, orderId, runId, amount, "approved"]);
    await exec(pay, [runId + "-payment", orderId, approval, amount]);
    await rejects("pago duplicado", pay, [runId, orderId, approval, amount]);

    const issue = "INSERT INTO invoices (id, order_id, series_code, number, total_cents) VALUES (?, ?, ?, ?, ?)";
    await rejects("factura de pedido sin pago", issue, [runId, secondOrder, series, 1, amount]);
    const { rows: [counter] } = await exec("UPDATE invoice_series SET next_number = next_number + 1 WHERE code = ? RETURNING next_number - 1 AS number", [series]);
    assert.equal(counter.number, 1);
    await exec(issue, [invoice, orderId, series, counter.number, amount]);
    await rejects("segunda factura del pedido", issue, [runId, orderId, series, 2, amount]);

    const approval2 = approval + "2";
    await exec(attempt, [approval2, secondOrder, approval2, amount, "approved"]);
    await exec(pay, [runId + "-payment2", secondOrder, approval2, amount]);
    await rejects("número de factura duplicado en la serie", issue, [runId, secondOrder, series, counter.number, amount]);
    const { rows: [secondCounter] } = await exec("UPDATE invoice_series SET next_number = next_number + 1 WHERE code = ? RETURNING next_number - 1 AS number", [series]);
    assert.equal(secondCounter.number, 2);
    await exec(issue, [invoice + "2", secondOrder, series, secondCounter.number, amount]);

    await exec("UPDATE orders SET status = 'paid' WHERE id IN (?, ?)", [orderId, secondOrder]);
    await exec("INSERT INTO loyalty_rewards (id, name, points_required, product_id) VALUES (?, 'Canje ficticio', 10, 'demo-copa-rosinelda')", [reward]);
    const earnPoints = `INSERT INTO loyalty_entries (id, request_key, order_id, customer_id, kind, points_delta)
      VALUES (?, ?, ?, ?, 'earn', 10)`;
    await exec(earnPoints, [earn, earn, orderId, customer]);
    await rejects("puntos ganados duplicados", earnPoints, [runId, runId, orderId, customer]);
    const redeem = `INSERT INTO loyalty_entries (id, request_key, order_id, customer_id, kind, points_delta, reward_id, reward_cost)
      VALUES (?, ?, ?, ?, 'redeem', -10, ?, 10)`;
    await exec(redeem, [runId + "-redeem", runId + "-redeem", secondOrder, customer, reward]);
    await rejects("canje duplicado", redeem, [runId, runId, secondOrder, customer, reward]);
    const { rows: [loyalty] } = await exec("SELECT points FROM loyalty_balances WHERE customer_id = ?", [customer]);
    assert.equal(loyalty.points, 0);

    const opening = await exec("SELECT available_quantity FROM inventory_balances WHERE ingredient_id = 'demo-chispas'");
    const move = runId + "-stock";
    await exec("INSERT INTO stock_movements (id, ingredient_id, quantity_delta, reason) VALUES (?, 'demo-chispas', -8, 'verification')", [move]);
    await rejects("movimiento de otro ingrediente",
      "INSERT INTO order_stock_movements VALUES (?, 'demo-vainilla', ?, 'sale')", [orderId, move]);
    await exec("INSERT INTO order_stock_movements VALUES (?, 'demo-chispas', ?, 'sale')", [orderId, move]);
    const { rows: [balance] } = await exec("SELECT available_quantity FROM inventory_balances WHERE ingredient_id = 'demo-chispas'");
    assert.equal(balance.available_quantity, opening.rows[0].available_quantity - 8);

    const voidInvoice = "INSERT INTO invoice_voids (invoice_id, request_key, staff_id, reason) VALUES (?, ?, ?, 'Prueba de anulación')";
    await exec(voidInvoice, [invoice, runId, staff]);
    await rejects("anulación duplicada", voidInvoice, [invoice, runId + "-void", staff]);
    await exec("INSERT INTO order_audit_events (id, order_id, staff_id, event_type, request_key) VALUES (?, ?, ?, 'voided', ?)", [runId, orderId, staff, runId]);

    const { rows: [detail] } = await exec("SELECT line_subtotal_cents FROM order_items WHERE order_id = ?", [orderId]);
    assert.equal(detail.line_subtotal_cents, 325);
    check = "reversión de la prueba";
  } finally {
    await tx.rollback();
  }

  const { rows: [remaining] } = await db.execute({
    sql: `SELECT
      (SELECT COUNT(*) FROM orders WHERE id = ?) +
      (SELECT COUNT(*) FROM invoice_series WHERE code = ?) +
      (SELECT COUNT(*) FROM stock_movements WHERE id = ?) +
      (SELECT COUNT(*) FROM staff_users WHERE id = ?) AS count`,
    args: [orderId, series, runId + "-stock", staff],
  });
  assert.equal(remaining.count, 0);
  console.log(JSON.stringify({ objects: objects.map(({ type, name }) => ({ type, name })),
    migrations: migrations.map(({ name }) => name), seed, combo, foreignKeyViolations: broken.length,
    rejected: verified, invoiceSequence: [1, 2], rollbackRemainder: remaining.count }, null, 2));
} catch (error) {
  const code = String(error.code ?? error.name);
  console.error("Verificación fallida en " + check + " [" + (/^[\w]+$/.test(code) ? code : "ERROR") + "].");
  process.exitCode = 1;
} finally {
  db.close();
}
