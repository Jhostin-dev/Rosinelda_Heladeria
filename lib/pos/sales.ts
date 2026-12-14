import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { Client, InArgs, Row, Transaction } from "@libsql/client/web";
import { legacyBranchId } from "@/lib/branches/model";
import { canUseBranch } from "@/lib/branches/repository";
import { normalizeMembershipCode } from "@/lib/customers/model";
import type { Staff } from "./auth";
import { totals, type Checkout, type SaleResult } from "./model";

type Executor = Pick<Client, "execute"> | Pick<Transaction, "execute">;
export class SaleError extends Error {
  constructor(message: string, readonly status = 409) { super(message); }
}

export async function rows(db: Executor, sql: string, args: InArgs = []): Promise<Row[]> {
  return (await db.execute({ sql, args })).rows;
}

async function write<T>(db: Client, operation: (tx: Transaction) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let tx: Transaction | undefined;
    try {
      tx = await db.transaction("write");
      const result = await operation(tx);
      await tx.commit();
      return result;
    } catch (error) {
      if (tx && !tx.closed) await tx.rollback();
      const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
      if (attempt >= 4 || !/SQLITE_(BUSY|LOCKED)/.test(code)) throw error;
      await delay(75 * 2 ** attempt);
    }
  }
}

export async function currentTax(db: Executor) {
  const now = new Date().toISOString();
  const [rate] = await rows(db, `SELECT id, rate_bps FROM tax_rates
    WHERE effective_from <= ? AND (effective_until IS NULL OR effective_until > ?)
    ORDER BY effective_from DESC LIMIT 1`, [now, now]);
  if (!rate) throw new SaleError("La caja necesita una configuración vigente de IVA.", 503);
  return { id: String(rate.id), bps: Number(rate.rate_bps) };
}

async function audit(tx: Transaction, order: string, staff: string, event: string, key: string) {
  await tx.execute({
    sql: "INSERT INTO order_audit_events(id,order_id,staff_id,event_type,request_key) VALUES (?,?,?,?,?)",
    args: [randomUUID(), order, staff, event, key + ":" + event],
  });
}

async function resolveCustomer(tx: Transaction, input: Checkout) {
  if (input.customer === "final") return null;
  if (input.customer === "demo") {
    const [row] = await rows(tx, "SELECT id FROM customers WHERE id='demo-pos-cliente' AND active=1");
    if (!row) throw new SaleError("El cliente ficticio no está disponible.");
    return String(row.id);
  }
  const code = normalizeMembershipCode(input.customerCode ?? "");
  const [row] = await rows(tx, `SELECT c.id FROM customers c
    JOIN customer_accounts a ON a.customer_id=c.id
    WHERE c.account_code=? AND c.active=1`, [code]);
  if (!row) throw new SaleError("No se encontró un cliente del club con ese código.", 404);
  return String(row.id);
}

async function movement(tx: Transaction, orderId: string, ingredient: string, delta: number, kind: "sale" | "void", branchId: string) {
  const id = randomUUID();
  await tx.execute({
    sql: "INSERT INTO stock_movements(id,ingredient_id,quantity_delta,reason,branch_id) VALUES (?,?,?,?,?)",
    args: [id, ingredient, delta, kind === "sale" ? "pos_sale" : "pos_void", branchId],
  });
  await tx.execute({
    sql: "INSERT INTO order_stock_movements(order_id,ingredient_id,movement_id,kind) VALUES (?,?,?,?)",
    args: [orderId, ingredient, id, kind],
  });
}

export async function checkout(db: Client, staff: Staff, input: Checkout): Promise<SaleResult> {
  if (staff.role === "kitchen") throw new SaleError("Cocina no puede cobrar.", 403);
  const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const branchId = input.branchId ?? legacyBranchId;
  return write(db, async (tx): Promise<SaleResult> => {
    if (!await canUseBranch(tx, staff, branchId)) throw new SaleError("No tienes acceso a esta sucursal.", 403);
    const [prior] = await rows(tx, `SELECT o.staff_id, pr.fingerprint, pr.rejection_reason, i.id AS invoice_id
      FROM orders o JOIN pos_checkout_requests pr ON pr.order_id=o.id
      LEFT JOIN invoices i ON i.order_id=o.id WHERE o.checkout_key=?`, [input.key]);
    if (prior) {
      if (prior.fingerprint !== fingerprint || prior.staff_id !== staff.id) throw new SaleError("Esta solicitud ya se usó para otra operación.");
      if (prior.invoice_id) return { status: "approved", invoiceId: String(prior.invoice_id) };
      return { status: "declined", reason: String(prior.rejection_reason) };
    }

    const slots = input.lines.map(() => "?").join(",");
    const options = await rows(tx, `SELECT p.id,p.name,p.price_cents,p.requires_preparation,r.id AS recipe_id
      FROM products p JOIN categories c ON c.id=p.category_id AND c.active=1
      LEFT JOIN recipes r ON r.product_id=p.id
      WHERE p.active=1 AND p.purchasable=1 AND p.price_cents>0 AND p.id IN (${slots})`, input.lines.map((line) => line.id));
    if (options.length !== input.lines.length) throw new SaleError("Un producto ya no está disponible. Actualiza la caja.");

    const products = new Map(options.map((option) => [String(option.id), option]));
    const lines = input.lines.map((line) => {
      const product = products.get(line.id)!;
      return { ...line, name: String(product.name), unitPrice: Number(product.price_cents), prepare: product.requires_preparation === 1, recipe: product.recipe_id };
    });
    const subtotal = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    if (input.discount > subtotal) throw new SaleError("El descuento supera el subtotal.", 400);
    const rate = await currentTax(tx);
    const amount = totals(subtotal, input.discount, rate.bps);
    if (amount.total !== input.expectedTotal) throw new SaleError("El precio o el IVA cambió. Actualiza la caja antes de cobrar.");

    const components = await rows(tx, `SELECT r.id AS recipe_id,r.product_id,i.id,i.name,ri.quantity,b.available_quantity
      FROM recipes r JOIN recipe_items ri ON ri.recipe_id=r.id JOIN ingredients i ON i.id=ri.ingredient_id
      JOIN branch_inventory_balances b ON b.ingredient_id=i.id AND b.branch_id=?
      WHERE r.product_id IN (${slots})`, [branchId, ...input.lines.map((line) => line.id)]);
    const quantities = new Map(lines.map((line) => [line.id, line.quantity]));
    const recipes = new Set(components.map((component) => component.recipe_id));
    if (lines.some((line) => !recipes.has(line.recipe))) throw new SaleError("Uno de los productos no tiene una receta completa.");

    const required = new Map<string, { name: string; available: number; quantity: number }>();
    for (const component of components) {
      const id = String(component.id);
      const quantity = Number(component.quantity) * quantities.get(String(component.product_id))!;
      if (!Number.isSafeInteger(quantity) || quantity < 1) throw new SaleError("Una receta tiene cantidades inválidas.");
      required.set(id, {
        name: String(component.name), available: Number(component.available_quantity),
        quantity: quantity + (required.get(id)?.quantity ?? 0),
      });
    }
    for (const item of required.values()) {
      if (item.quantity > item.available) throw new SaleError("Stock insuficiente: " + item.name + ".");
    }

    const payment = input.payment;
    let rejection: string | null = null;
    if (payment.method === "cash" && payment.tendered < amount.total) rejection = "El efectivo recibido es insuficiente.";
    if (payment.method === "card" && payment.scenario === "decline") rejection = "La tarjeta simulada fue rechazada.";
    if (payment.method === "transfer" && (await rows(tx, `SELECT 1 FROM pos_payment_details
      WHERE method='transfer' AND outcome='approved' AND transfer_reference=?`, [payment.reference])).length) {
      rejection = "La referencia de transferencia ya fue utilizada.";
    }

    const id = randomUUID();
    const attemptId = randomUUID();
    const customerId = await resolveCustomer(tx, input);
    const [shift] = await rows(tx, `SELECT id FROM cash_shifts
      WHERE branch_id=? AND staff_id=? AND status='open' ORDER BY opened_at DESC LIMIT 1`, [branchId, staff.id]);
    if (staff.role === "cashier" && !shift) {
      throw new SaleError("No hay un turno de caja abierto para tu cuenta en esta sucursal. Pide a administración que lo abra.", 409);
    }
    await tx.execute({
      sql: `INSERT INTO orders(id,checkout_key,customer_id,staff_id,branch_id,shift_id,status,tax_rate_id,tax_bps,
        subtotal_cents,discount_cents,tax_cents,total_cents) VALUES (?,?,?,?,?,?,'pending',?,?,?,?,?,?)`,
      args: [id, input.key, customerId, staff.id, branchId, shift ? String(shift.id) : null,
        rate.id, rate.bps, amount.subtotal, amount.discount, amount.tax, amount.total],
    });
    await tx.execute({
      sql: "INSERT INTO pos_checkout_requests(order_id,fingerprint,rejection_reason) VALUES (?,?,?)",
      args: [id, fingerprint, rejection],
    });
    await audit(tx, id, staff.id, "created", input.key);

    for (const [index, line] of lines.entries()) {
      const lineNo = index + 1;
      await tx.execute({
        sql: "INSERT INTO order_items(order_id,line_no,product_id,name,quantity,unit_price_cents) VALUES (?,?,?,?,?,?)",
        args: [id, lineNo, line.id, line.name, line.quantity, line.unitPrice],
      });
      await tx.execute({ sql: "INSERT INTO order_item_recipes VALUES (?,?,?,1)", args: [id, lineNo, line.recipe] });
    }

    const outcome = rejection ? "declined" : "approved";
    await tx.execute({
      sql: "INSERT INTO payment_attempts(id,order_id,request_key,amount_cents,outcome) VALUES (?,?,?,?,?)",
      args: [attemptId, id, input.key, amount.total, outcome],
    });
    await tx.execute({
      sql: `INSERT INTO pos_payment_details(attempt_id,order_id,amount_cents,outcome,method,tendered_cents,change_cents,transfer_reference)
        VALUES (?,?,?,?,?,?,?,?)`,
      args: [attemptId, id, amount.total, outcome, payment.method,
        payment.method === "cash" ? payment.tendered : null,
        payment.method === "cash" && !rejection ? payment.tendered - amount.total : null,
        payment.method === "transfer" ? payment.reference : null],
    });
    if (rejection) {
      await audit(tx, id, staff.id, "payment_declined", input.key);
      return { status: "declined", reason: rejection };
    }

    for (const [ingredient, item] of required) await movement(tx, id, ingredient, -item.quantity, "sale", branchId);
    await tx.execute({
      sql: "INSERT INTO payments(id,order_id,attempt_id,amount_cents,method) VALUES (?,?,?,?,?)",
      args: [randomUUID(), id, attemptId, amount.total, payment.method === "cash" ? "simulated_cash" : "simulated_card"],
    });
    const [series] = await rows(tx, `UPDATE invoice_series SET next_number=next_number+1
      WHERE code='DEMO' RETURNING code,next_number-1 AS number`);
    if (!series) throw new SaleError("No existe la serie de facturas internas DEMO.", 503);
    const invoiceId = randomUUID();
    await tx.execute({
      sql: "INSERT INTO invoices(id,order_id,series_code,number,total_cents) VALUES (?,?,?,?,?)",
      args: [invoiceId, id, series.code, series.number, amount.total],
    });
    if (customerId) {
      await tx.execute({
        sql: "INSERT INTO loyalty_entries(id,request_key,order_id,customer_id,kind,points_delta) VALUES (?,?,?,?,'earn',1)",
        args: [randomUUID(), input.key + ":earn", id, customerId],
      });
    }
    await tx.execute({ sql: "UPDATE orders SET status='paid' WHERE id=?", args: [id] });
    if (lines.some((line) => line.prepare)) {
      await tx.execute({ sql: "INSERT INTO pos_preparation(order_id,status) VALUES (?,'confirmed')", args: [id] });
      await tx.execute({
        sql: `INSERT INTO pos_preparation_items(order_id,line_no)
          SELECT oi.order_id,oi.line_no FROM order_items oi JOIN products p ON p.id=oi.product_id
          WHERE oi.order_id=? AND p.requires_preparation=1`,
        args: [id],
      });
      await tx.execute({
        sql: "INSERT INTO pos_preparation_events(order_id,status,staff_id) VALUES (?,'confirmed',?)",
        args: [id, staff.id],
      });
    }
    await audit(tx, id, staff.id, "paid", input.key);
    await audit(tx, id, staff.id, "invoiced", input.key);
    return { status: "approved", invoiceId };
  });
}

export async function voidInvoice(db: Client, staff: Staff, invoiceId: string, key: string, reason: string) {
  if (staff.role !== "admin") throw new SaleError("Solo un administrador puede anular.", 403);

  return write(db, async (tx) => {
    const [invoice] = await rows(tx, `SELECT i.order_id,o.status,o.branch_id,v.request_key,v.staff_id,v.reason
      FROM invoices i JOIN orders o ON o.id=i.order_id LEFT JOIN invoice_voids v ON v.invoice_id=i.id WHERE i.id=?`, [invoiceId]);
    if (!invoice) throw new SaleError("No se encontró la factura.", 404);
    const branchId = invoice.branch_id === null ? legacyBranchId : String(invoice.branch_id);
    if (!await canUseBranch(tx, staff, branchId)) throw new SaleError("No tienes acceso a la sucursal de la factura.", 403);
    if (invoice.request_key === key && invoice.staff_id === staff.id && invoice.reason === reason) return;
    if (invoice.request_key || invoice.status !== "paid") throw new SaleError("La factura ya no se puede anular.");
    if ((await rows(tx, "SELECT 1 FROM invoice_voids WHERE request_key=?", [key])).length) {
      throw new SaleError("Esta solicitud ya se usó para otra anulación.");
    }

    const orderId = String(invoice.order_id);
    const movements = await rows(tx, `SELECT sm.ingredient_id,sm.quantity_delta FROM order_stock_movements os
      JOIN stock_movements sm ON sm.id=os.movement_id WHERE os.order_id=? AND os.kind='sale'`, [orderId]);
    if (!movements.length || movements.some((item) => Number(item.quantity_delta) >= 0)) {
      throw new SaleError("No se encontraron consumos válidos para revertir la factura.");
    }
    await tx.execute({
      sql: "INSERT INTO invoice_voids(invoice_id,request_key,staff_id,reason) VALUES (?,?,?,?)",
      args: [invoiceId, key, staff.id, reason],
    });
    for (const item of movements) await movement(tx, orderId, String(item.ingredient_id), -Number(item.quantity_delta), "void", branchId);

    const entries = await rows(tx, "SELECT id,customer_id,points_delta FROM loyalty_entries WHERE order_id=? AND kind IN ('earn','redeem')", [orderId]);
    for (const entry of entries) {
      await tx.execute({
        sql: `INSERT INTO loyalty_entries(id,request_key,order_id,customer_id,kind,points_delta,reversal_of)
          VALUES (?,?,?,?,'reverse',?,?)`,
        args: [randomUUID(), key + ":" + entry.id, orderId, entry.customer_id, -Number(entry.points_delta), entry.id],
      });
    }
    await tx.execute({ sql: "UPDATE orders SET status='void' WHERE id=?", args: [orderId] });
    const ticket = await tx.execute({
      sql: "UPDATE pos_preparation SET status='cancelled' WHERE order_id=? AND status NOT IN ('delivered','cancelled')",
      args: [orderId],
    });
    if (ticket.rowsAffected) {
      await tx.execute({
        sql: "INSERT INTO pos_preparation_events(order_id,status,staff_id) VALUES (?,'cancelled',?)",
        args: [orderId, staff.id],
      });
    }
    await audit(tx, orderId, staff.id, "voided", key);
  });
}
