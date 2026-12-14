import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { Client, InArgs, Row, Transaction } from "@libsql/client/web";
import { selectedOptions, optionTotal, type OptionKind } from "@/lib/builder/model";
import { canUseBranch, listBranches } from "@/lib/branches/repository";
import type { Staff } from "@/lib/pos/auth";
import { totals } from "@/lib/pos/model";
import {
  deliveryNoteProblem,
  guestEmailProblem,
  guestNameProblem,
  normalizePublicOrderCode,
  publicStatusLabel,
  type PublicFulfillment,
  type PublicOrderDetail,
  type PublicOrderStatus,
  type PublicOrderSummary,
  type PublicPaymentMethod,
} from "./model";

type Executor = Pick<Client, "execute"> | Pick<Transaction, "execute">;

export class CheckoutError extends Error {
  constructor(message: string, readonly status = 409) {
    super(message);
  }
}

const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function rows(db: Executor, sql: string, args: InArgs = []): Promise<Row[]> {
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

function newCode() {
  let code = "PED-";
  for (let index = 0; index < 8; index++) code += codeAlphabet[randomInt(codeAlphabet.length)];
  return code;
}

async function taxBps(db: Executor) {
  const now = new Date().toISOString();
  const [rate] = await rows(db, `SELECT rate_bps FROM tax_rates
    WHERE effective_from <= ? AND (effective_until IS NULL OR effective_until > ?)
    ORDER BY effective_from DESC LIMIT 1`, [now, now]);
  if (!rate) throw new CheckoutError("La tienda no tiene una configuración vigente de IVA.", 503);
  return Number(rate.rate_bps);
}

type CheckoutLine = {
  productId: string | null;
  configuration: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
  recipes: { recipeId: string; portionsPerUnit: number }[];
};

async function repriceCart(db: Executor, cartId: string) {
  const items = await rows(db, `SELECT line_key,product_id,configuration,name,quantity
    FROM cart_items WHERE cart_id=? ORDER BY rowid`, [cartId]);
  if (!items.length) throw new CheckoutError("Tu carrito está vacío.", 400);

  const lines: CheckoutLine[] = [];
  for (const item of items) {
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new CheckoutError("Una cantidad del carrito no es válida.");
    }

    if (item.product_id !== null) {
      const [product] = await rows(db, `SELECT p.id,p.name,p.price_cents,r.id AS recipe_id
        FROM products p JOIN categories c ON c.id=p.category_id AND c.active=1
        LEFT JOIN recipes r ON r.product_id=p.id
        WHERE p.id=? AND p.active=1 AND p.purchasable=1 AND p.price_cents>0`, [String(item.product_id)]);
      if (!product || product.recipe_id === null) {
        throw new CheckoutError("Un producto del carrito ya no está disponible. Actualiza el carrito.");
      }
      lines.push({
        productId: String(product.id),
        configuration: null,
        name: String(product.name),
        quantity,
        unitPrice: Number(product.price_cents),
        recipes: [{ recipeId: String(product.recipe_id), portionsPerUnit: 1 }],
      });
      continue;
    }

    let configuration: { id: string; kind: OptionKind }[];
    try {
      configuration = JSON.parse(String(item.configuration)) as { id: string; kind: OptionKind }[];
    } catch {
      throw new CheckoutError("Un helado personalizado del carrito no es válido.");
    }
    if (!Array.isArray(configuration) || !configuration.length) {
      throw new CheckoutError("Un helado personalizado del carrito no es válido.");
    }

    const ids = configuration.map((option) => option.id);
    if (new Set(ids).size !== ids.length) throw new CheckoutError("Un helado personalizado tiene opciones repetidas.");
    const placeholders = ids.map(() => "?").join(",");
    const options = (await rows(db, `SELECT o.id,o.kind,o.name,o.price_cents,o.recipe_id,o.is_demo
      FROM builder_options o
      WHERE o.active=1 AND o.id IN (${placeholders})
        AND EXISTS (SELECT 1 FROM recipe_items ri WHERE ri.recipe_id=o.recipe_id)`,
    ids)).map((row) => ({
      id: String(row.id),
      kind: String(row.kind) as OptionKind,
      name: String(row.name),
      priceInCents: Number(row.price_cents),
      recipeId: String(row.recipe_id),
      demo: row.is_demo === 1,
    }));
    if (options.length !== ids.length) {
      throw new CheckoutError("Alguna opción del constructor ya no está disponible. Actualiza el carrito.");
    }

    const presentation = options.find((option) => option.kind === "presentation" && option.id === configuration.find((option) => option.kind === "presentation")?.id);
    const flavor = options.find((option) => option.kind === "flavor" && option.id === configuration.find((option) => option.kind === "flavor")?.id);
    const toppingIds = configuration.filter((option) => option.kind === "topping").map((option) => option.id);
    const selected = selectedOptions(options, {
      presentation: presentation?.id ?? "",
      flavor: flavor?.id ?? "",
      toppings: toppingIds,
    });
    if (!selected) throw new CheckoutError("Un helado personalizado ya no tiene una combinación válida.");

    lines.push({
      productId: null,
      configuration: JSON.stringify(selected.map((option) => ({ id: option.id, kind: option.kind, recipeId: option.recipeId }))),
      name: selected.map((option) => option.name).join(" · "),
      quantity,
      unitPrice: optionTotal(selected),
      recipes: selected.map((option) => ({ recipeId: option.recipeId, portionsPerUnit: 1 })),
    });
  }

  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const rate = await taxBps(db);
  const amount = totals(subtotal, 0, rate);
  return { lines, subtotal, taxBps: rate, amount };
}

async function requiredIngredients(db: Executor, lines: CheckoutLine[]) {
  const recipeIds = [...new Set(lines.flatMap((line) => line.recipes.map((recipe) => recipe.recipeId)))];
  if (!recipeIds.length) return new Map<string, { name: string; quantity: number }>();
  const placeholders = recipeIds.map(() => "?").join(",");
  const components = await rows(db, `SELECT ri.recipe_id,ri.ingredient_id,i.name,ri.quantity
    FROM recipe_items ri JOIN ingredients i ON i.id=ri.ingredient_id
    WHERE ri.recipe_id IN (${placeholders})`, recipeIds);
  const required = new Map<string, { name: string; quantity: number }>();
  for (const line of lines) {
    for (const recipe of line.recipes) {
      for (const component of components.filter((row) => String(row.recipe_id) === recipe.recipeId)) {
        const ingredient = String(component.ingredient_id);
        const quantity = Number(component.quantity) * recipe.portionsPerUnit * line.quantity;
        const current = required.get(ingredient);
        required.set(ingredient, {
          name: String(component.name),
          quantity: quantity + (current?.quantity ?? 0),
        });
      }
    }
  }
  return required;
}

async function checkStock(db: Executor, branchId: string, required: Map<string, { name: string; quantity: number }>) {
  if (!required.size) return;
  const ids = [...required.keys()];
  const placeholders = ids.map(() => "?").join(",");
  const balances = await rows(db, `SELECT ingredient_id,available_quantity
    FROM branch_inventory_balances WHERE branch_id=? AND ingredient_id IN (${placeholders})`,
  [branchId, ...ids]);
  const available = new Map(balances.map((row) => [String(row.ingredient_id), Number(row.available_quantity)]));
  for (const [ingredient, item] of required) {
    if ((available.get(ingredient) ?? 0) < item.quantity) {
      throw new CheckoutError("No hay existencias suficientes en la sucursal para " + item.name + ".");
    }
  }
}

async function orderDetail(db: Executor, orderId: string): Promise<PublicOrderDetail | null> {
  const [order] = await rows(db, `SELECT o.*,b.name AS branch_name,
    COALESCE(a.display_name,o.guest_name,'Cliente') AS customer_name
    FROM public_orders o JOIN branches b ON b.id=o.branch_id
    LEFT JOIN customers c ON c.id=o.customer_id
    LEFT JOIN customer_accounts a ON a.customer_id=c.id
    WHERE o.id=?`, [orderId]);
  if (!order) return null;
  const [items, events] = await Promise.all([
    rows(db, `SELECT name,quantity,unit_price_cents,line_subtotal_cents,configuration
      FROM public_order_items WHERE order_id=? ORDER BY line_no`, [orderId]),
    rows(db, `SELECT id,event_type,actor_type,note,created_at
      FROM public_order_events WHERE order_id=? ORDER BY created_at,id`, [orderId]),
  ]);
  return {
    id: String(order.id),
    code: String(order.code),
    status: String(order.status) as PublicOrderStatus,
    branchId: String(order.branch_id),
    branchName: String(order.branch_name),
    fulfillment: String(order.fulfillment) as PublicFulfillment,
    total: Number(order.total_cents),
    subtotal: Number(order.subtotal_cents),
    tax: Number(order.tax_cents),
    taxBps: Number(order.tax_bps),
    itemCount: items.length,
    units: items.reduce((sum, item) => sum + Number(item.quantity), 0),
    itemsLabel: items.map((item) => `${String(item.name)} x${Number(item.quantity)}`).join(", "),
    createdAt: String(order.created_at),
    customerId: order.customer_id === null ? null : String(order.customer_id),
    customerName: String(order.customer_name),
    guestName: order.guest_name === null ? null : String(order.guest_name),
    guestEmail: order.guest_email === null ? null : String(order.guest_email),
    deliveryNote: order.delivery_note === null ? null : String(order.delivery_note),
    paymentMethod: String(order.payment_method) as PublicPaymentMethod,
    paymentStatus: String(order.payment_status) as "authorized" | "pending",
    confirmedAt: order.confirmed_at === null ? null : String(order.confirmed_at),
    readyAt: order.ready_at === null ? null : String(order.ready_at),
    deliveredAt: order.delivered_at === null ? null : String(order.delivered_at),
    cancelledAt: order.cancelled_at === null ? null : String(order.cancelled_at),
    cancelReason: order.cancel_reason === null ? null : String(order.cancel_reason),
    lines: items.map((item) => ({
      name: String(item.name),
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price_cents),
      subtotal: Number(item.line_subtotal_cents),
      configuration: item.configuration === null ? null : String(item.configuration),
    })),
    events: events.map((event) => ({
      id: String(event.id),
      eventType: String(event.event_type),
      actorType: String(event.actor_type),
      note: event.note === null ? null : String(event.note),
      createdAt: String(event.created_at),
    })),
  };
}

function summary(order: Row): PublicOrderSummary {
  return {
    origin: order.origin === "pos" ? "pos" : "web",
    branchId: String(order.branch_id),
    paymentLabel: String(order.payment_label),
    id: String(order.id),
    code: String(order.code),
    status: String(order.status) as PublicOrderStatus,
    branchName: String(order.branch_name),
    fulfillment: String(order.fulfillment) as PublicFulfillment,
    total: Number(order.total_cents),
    itemCount: Number(order.item_count),
    units: Number(order.units),
    itemsLabel: String(order.items_label ?? ""),
    createdAt: String(order.created_at),
    customerName: String(order.customer_name),
  };
}

const summarySelect = `SELECT o.id,o.code,o.status,o.fulfillment,o.total_cents,o.created_at,b.name AS branch_name,
  o.branch_id,'web' AS origin,CASE WHEN o.status='cancelled' THEN 'Cancelado'
    WHEN o.payment_status='authorized' THEN 'Autorizado' ELSE 'Pago pendiente' END AS payment_label,
  COALESCE(a.display_name,o.guest_name,'Cliente') AS customer_name,
  (SELECT COUNT(*) FROM public_order_items i WHERE i.order_id=o.id) AS item_count,
  (SELECT COALESCE(SUM(i.quantity),0) FROM public_order_items i WHERE i.order_id=o.id) AS units,
  (SELECT GROUP_CONCAT(i.name || ' x' || i.quantity, ', ') FROM public_order_items i WHERE i.order_id=o.id) AS items_label
  FROM public_orders o JOIN branches b ON b.id=o.branch_id
  LEFT JOIN customers c ON c.id=o.customer_id
  LEFT JOIN customer_accounts a ON a.customer_id=c.id`;

export async function listCustomerPublicOrders(db: Client, customerId: string) {
  const result = await db.execute({
    sql: summarySelect + " WHERE o.customer_id=? ORDER BY o.created_at DESC,o.id DESC LIMIT 30",
    args: [customerId],
  });
  return result.rows.map(summary);
}

export async function listStaffPublicOrders(db: Client, staff: Staff) {
  const access = await listBranches(db, staff);
  if (!access || !access.branches.length) return [];
  const ids = access.branches.filter((branch) => branch.active).map((branch) => branch.id);
  if (!ids.length) return [];
  const placeholders = ids.map(() => "?").join(",");
  const result = await db.execute({
    sql: `SELECT * FROM (
      ${summarySelect} WHERE o.branch_id IN (${placeholders})
      UNION ALL
      SELECT 'pos-'||o.id,'CAJ-'||printf('%06d',i.number),t.status,'pickup',o.total_cents,t.created_at,
        b.name,o.branch_id,'pos',CASE WHEN o.status='void' THEN 'Anulado' ELSE 'Pagado' END,
        COALESCE(a.display_name,'Consumidor final'),COUNT(*),SUM(oi.quantity),
        GROUP_CONCAT(oi.name || ' x' || oi.quantity, ', ')
      FROM pos_preparation t JOIN orders o ON o.id=t.order_id
      JOIN invoices i ON i.order_id=o.id JOIN branches b ON b.id=o.branch_id
      JOIN pos_preparation_items l ON l.order_id=t.order_id
      JOIN order_items oi ON oi.order_id=l.order_id AND oi.line_no=l.line_no
      LEFT JOIN customer_accounts a ON a.customer_id=o.customer_id
      WHERE o.branch_id IN (${placeholders}) GROUP BY o.id
    ) WHERE status NOT IN ('cancelled','delivered') OR created_at >= datetime('now','-30 days')
    ORDER BY created_at ASC,id ASC`,
    args: [...ids, ...ids],
  });
  return result.rows.map(summary);
}

export async function updatePreparation(db: Client, staff: Staff, id: string, action: string) {
  const previous = action === "preparing" ? "confirmed" : action === "ready" ? "preparing"
    : action === "delivered" ? "ready" : null;
  if (!previous) throw new CheckoutError("Una venta cobrada se anula desde su factura.");
  if (staff.role !== "admin" && (action === "delivered" ? staff.role !== "cashier" : staff.role !== "kitchen")) {
    throw new CheckoutError("Tu rol no permite este cambio.", 403);
  }
  return write(db, async (tx) => {
    const [ticket] = await rows(tx, `SELECT o.branch_id,i.number,t.status FROM pos_preparation t
      JOIN orders o ON o.id=t.order_id JOIN invoices i ON i.order_id=o.id
      WHERE t.order_id=? AND o.status='paid'`, [id]);
    if (!ticket || !await canUseBranch(tx, staff, String(ticket.branch_id))) {
      throw new CheckoutError("Pedido fuera de tu sucursal o anulado.", 403);
    }
    if (ticket.status !== action) {
      const changed = await tx.execute({
        sql: "UPDATE pos_preparation SET status=? WHERE order_id=? AND status=?",
        args: [action, id, previous],
      });
      if (changed.rowsAffected !== 1) throw new CheckoutError("El pedido cambió. Actualiza el tablero.");
      await tx.execute({
        sql: "INSERT INTO pos_preparation_events(order_id,status,staff_id) VALUES (?,?,?)",
        args: [id, action, staff.id],
      });
    }
    return { id: "pos-" + id, code: "CAJ-" + String(ticket.number).padStart(6, "0"), status: action };
  });
}

export async function getPublicOrderByCode(db: Client, code: string) {
  const [order] = await rows(db, "SELECT id FROM public_orders WHERE code=?", [normalizePublicOrderCode(code)]);
  const detail = order && await orderDetail(db, String(order.id));
  if (!detail) return null;

  return {
    code: detail.code,
    status: detail.status,
    createdAt: detail.createdAt,
    branchName: detail.branchName,
    fulfillment: detail.fulfillment,
    paymentMethod: detail.paymentMethod,
    subtotal: detail.subtotal,
    tax: detail.tax,
    taxBps: detail.taxBps,
    total: detail.total,
    lines: detail.lines.map(({ name, quantity, subtotal }) => ({ name, quantity, subtotal })),
    events: detail.events.map(({ id, eventType, createdAt }) => ({ id, eventType, createdAt })),
  };
}

export async function createPublicOrder(db: Client, input: {
  key: string;
  cartId: string;
  customerId: string | null;
  guestName?: string;
  guestEmail?: string;
  branchId: string;
  fulfillment: PublicFulfillment;
  deliveryNote?: string;
  paymentMethod: PublicPaymentMethod;
  expectedTotal: number;
}) {
  return write(db, async (tx) => {
    const [prior] = await rows(tx, "SELECT id FROM public_orders WHERE order_key=?", [input.key]);
    if (prior) {
      const existing = await orderDetail(tx, String(prior.id));
      if (!existing) throw new CheckoutError("No se encontró el pedido existente.", 503);
      return existing;
    }

    const [branch] = await rows(tx, "SELECT id FROM branches WHERE id=? AND active=1", [input.branchId]);
    if (!branch) throw new CheckoutError("La sucursal seleccionada no está disponible.", 404);

    const note = input.deliveryNote?.trim() ?? "";
    const noteProblem = deliveryNoteProblem(input.fulfillment, note);
    if (noteProblem) throw new CheckoutError(noteProblem, 400);

    let guestName: string | null = null;
    let guestEmail: string | null = null;
    if (!input.customerId) {
      const name = input.guestName?.trim() ?? "";
      const nameProblem = guestNameProblem(name);
      if (nameProblem) throw new CheckoutError(nameProblem, 400);
      const email = input.guestEmail?.trim() ?? "";
      const emailProblem = guestEmailProblem(email);
      if (emailProblem) throw new CheckoutError(emailProblem, 400);
      guestName = name;
      guestEmail = email || null;
    }

    const cart = await repriceCart(tx, input.cartId);
    if (cart.amount.total !== input.expectedTotal) {
      throw new CheckoutError("El precio del carrito cambió. Revisa el total antes de confirmar.");
    }
    const required = await requiredIngredients(tx, cart.lines);
    await checkStock(tx, input.branchId, required);
    const paymentStatus = input.paymentMethod === "card" ? "authorized" : "pending";

    let code = newCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const [taken] = await rows(tx, "SELECT 1 FROM public_orders WHERE code=?", [code]);
      if (!taken) break;
      code = newCode();
    }

    const id = randomUUID();
    await tx.execute({
      sql: `INSERT INTO public_orders(id,order_key,code,customer_id,guest_name,guest_email,branch_id,
        fulfillment,delivery_note,status,payment_method,payment_status,tax_bps,subtotal_cents,
        discount_cents,tax_cents,total_cents,inventory_state)
        VALUES (?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,0,?,?,'none')`,
      args: [id, input.key, code, input.customerId, guestName, guestEmail, input.branchId, input.fulfillment,
        input.fulfillment === "delivery" ? note : null, input.paymentMethod, paymentStatus, cart.taxBps,
        cart.amount.subtotal, cart.amount.tax, cart.amount.total],
    });

    for (const [index, line] of cart.lines.entries()) {
      const lineNo = index + 1;
      await tx.execute({
        sql: `INSERT INTO public_order_items(order_id,line_no,product_id,configuration,name,quantity,unit_price_cents)
          VALUES (?,?,?,?,?,?,?)`,
        args: [id, lineNo, line.productId, line.configuration, line.name, line.quantity, line.unitPrice],
      });
      for (const recipe of line.recipes) {
        await tx.execute({
          sql: "INSERT INTO public_order_item_recipes(order_id,line_no,recipe_id,portions_per_unit) VALUES (?,?,?,?)",
          args: [id, lineNo, recipe.recipeId, recipe.portionsPerUnit],
        });
      }
    }

    await tx.execute({
      sql: "INSERT INTO public_order_payments(order_id,amount_cents,method,status,reference) VALUES (?,?,?,?,?)",
      args: [id, cart.amount.total, input.paymentMethod, paymentStatus,
        input.paymentMethod === "card" ? "SIM-" + code : null],
    });
    await tx.execute({
      sql: "INSERT INTO public_order_events(id,order_id,event_type,actor_type,actor_id,note) VALUES (?,?,'created',?,?,?)",
      args: [randomUUID(), id, input.customerId ? "customer" : "system", input.customerId, "Pedido creado desde la tienda pública."],
    });
    await tx.execute({
      sql: "INSERT INTO public_order_events(id,order_id,event_type,actor_type,note) VALUES (?,?,'payment','system',?)",
      args: [randomUUID(), id, input.paymentMethod === "card" ? "Pago simulado autorizado." : "Pago al retirar en el local."],
    });
    await tx.execute({ sql: "DELETE FROM cart_items WHERE cart_id=?", args: [input.cartId] });

    const saved = await orderDetail(tx, id);
    if (!saved) throw new CheckoutError("No se pudo registrar el pedido.", 503);
    return saved;
  });
}

const transitions: Record<string, { from: PublicOrderStatus[]; to: PublicOrderStatus }> = {
  confirm: { from: ["pending"], to: "confirmed" },
  preparing: { from: ["confirmed"], to: "preparing" },
  ready: { from: ["preparing"], to: "ready" },
  delivered: { from: ["ready"], to: "delivered" },
};

export async function updatePublicOrder(db: Client, staff: Staff, orderId: string, action: string, note = "") {
  if (staff.role === "kitchen" && action !== "preparing" && action !== "ready") {
    throw new CheckoutError("Cocina solo puede iniciar la preparación o marcar un pedido listo.", 403);
  }
  return write(db, async (tx) => {
    const [order] = await rows(tx, "SELECT * FROM public_orders WHERE id=?", [orderId]);
    if (!order) throw new CheckoutError("No se encontró el pedido.", 404);
    if (!await canUseBranch(tx, staff, String(order.branch_id))) {
      throw new CheckoutError("No tienes acceso a la sucursal de este pedido.", 403);
    }

    const current = String(order.status) as PublicOrderStatus;
    if (action === "cancel") {
      if (current === "cancelled") return orderDetail(tx, orderId);
      if (current === "delivered") throw new CheckoutError("Un pedido entregado no se puede cancelar.");
      if (order.inventory_state === "consumed") {
        const movements = await rows(tx, `SELECT ingredient_id,movement_id,quantity FROM public_order_stock_movements
          WHERE order_id=? AND kind='consume'`, [orderId]);
        for (const movement of movements) {
          const movementId = randomUUID();
          const quantity = Number(movement.quantity);
          await tx.execute({
            sql: "INSERT INTO stock_movements(id,ingredient_id,quantity_delta,reason,branch_id) VALUES (?,?,?,?,?)",
            args: [movementId, movement.ingredient_id, quantity, "public_order_cancel", order.branch_id],
          });
          await tx.execute({
            sql: "INSERT INTO public_order_stock_movements(order_id,ingredient_id,movement_id,kind,quantity) VALUES (?,?,?,'release',?)",
            args: [orderId, movement.ingredient_id, movementId, quantity],
          });
        }
        if (order.customer_id !== null) {
          await tx.execute({
            sql: `INSERT INTO public_order_loyalty_entries(id,request_key,order_id,customer_id,kind,points_delta)
              VALUES (?,?,?,?,'reverse',-1) ON CONFLICT(request_key) DO NOTHING`,
            args: [randomUUID(), "public-order:" + orderId + ":reverse", orderId, order.customer_id],
          });
        }
      }
      await tx.execute({
        sql: `UPDATE public_orders SET status='cancelled',cancelled_at=CURRENT_TIMESTAMP,cancel_reason=?,
          inventory_state=CASE WHEN inventory_state='consumed' THEN 'released' ELSE inventory_state END,
          updated_at=CURRENT_TIMESTAMP WHERE id=?`,
        args: [note.trim() || "Cancelado por el personal", orderId],
      });
      await tx.execute({
        sql: "INSERT INTO public_order_events(id,order_id,event_type,actor_type,actor_id,note) VALUES (?,?,'cancelled','staff',?,?)",
        args: [randomUUID(), orderId, staff.id, note.trim() || "Cancelado por el personal"],
      });
      return orderDetail(tx, orderId);
    }

    const transition = transitions[action];
    if (!transition || !transition.from.includes(current)) {
      throw new CheckoutError("El cambio de estado no es válido para este pedido.");
    }

    if (staff.role === "cashier" && (action === "preparing" || action === "ready")) {
      throw new CheckoutError("La preparación corresponde a Cocina.", 403);
    }

    if (action === "confirm") {
      const items = await rows(tx, `SELECT oi.product_id,oi.configuration,oi.name,oi.quantity,
        oir.recipe_id,oir.portions_per_unit
        FROM public_order_items oi
        JOIN public_order_item_recipes oir ON oir.order_id=oi.order_id AND oir.line_no=oi.line_no
        WHERE oi.order_id=?`, [orderId]);
      const lines: CheckoutLine[] = [];
      for (const item of items) {
        const existing = lines.find((line) => line.name === String(item.name) && line.quantity === Number(item.quantity));
        const recipe = { recipeId: String(item.recipe_id), portionsPerUnit: Number(item.portions_per_unit) };
        if (existing) existing.recipes.push(recipe);
        else lines.push({
          productId: item.product_id === null ? null : String(item.product_id),
          configuration: item.configuration === null ? null : String(item.configuration),
          name: String(item.name),
          quantity: Number(item.quantity),
          unitPrice: 0,
          recipes: [recipe],
        });
      }
      const required = await requiredIngredients(tx, lines);
      await checkStock(tx, String(order.branch_id), required);
      for (const [ingredient, item] of required) {
        const movementId = randomUUID();
        await tx.execute({
          sql: "INSERT INTO stock_movements(id,ingredient_id,quantity_delta,reason,branch_id) VALUES (?,?,?,?,?)",
          args: [movementId, ingredient, -item.quantity, "public_order", order.branch_id],
        });
        await tx.execute({
          sql: "INSERT INTO public_order_stock_movements(order_id,ingredient_id,movement_id,kind,quantity) VALUES (?,?,?,'consume',?)",
          args: [orderId, ingredient, movementId, item.quantity],
        });
      }
      if (order.customer_id !== null) {
        await tx.execute({
          sql: `INSERT INTO public_order_loyalty_entries(id,request_key,order_id,customer_id,kind,points_delta)
            VALUES (?,?,?,?,'earn',1) ON CONFLICT(request_key) DO NOTHING`,
          args: [randomUUID(), "public-order:" + orderId + ":earn", orderId, order.customer_id],
        });
      }
    }

    const updates: string[] = ["status=?", "updated_at=CURRENT_TIMESTAMP"];
    const args: (string | null)[] = [transition.to];
    if (staff.role === "cashier" && (action === "preparing" || action === "ready")) {
      throw new CheckoutError("La preparación corresponde a Cocina.", 403);
    }

    if (action === "confirm") {
      updates.push("inventory_state='consumed'", "confirmed_at=CURRENT_TIMESTAMP");
    }
    if (action === "ready") updates.push("ready_at=CURRENT_TIMESTAMP");
    if (action === "delivered") updates.push("delivered_at=CURRENT_TIMESTAMP");
    args.push(orderId);
    await tx.execute({ sql: `UPDATE public_orders SET ${updates.join(",")} WHERE id=?`, args });
    await tx.execute({
      sql: "INSERT INTO public_order_events(id,order_id,event_type,actor_type,actor_id,note) VALUES (?,?,?,'staff',?,?)",
      args: [randomUUID(), orderId, action === "confirm" ? "confirmed" : action, staff.id, note.trim() || publicStatusLabel(transition.to)],
    });
    return orderDetail(tx, orderId);
  });
}
