import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { Client, InArgs, Row, Transaction } from "@libsql/client/web";
import { canUseBranch } from "@/lib/branches/repository";
import type { Staff } from "@/lib/pos/auth";
import {
  normalizeRedemptionCode,
  type CashierRedemption,
  type RedemptionRequest,
  type RedemptionReward,
  type RedemptionStatus,
} from "./model";

type Executor = Pick<Client, "execute"> | Pick<Transaction, "execute">;

export class RedemptionError extends Error {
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
  let code = "REC-";
  for (let index = 0; index < 8; index++) code += codeAlphabet[randomInt(codeAlphabet.length)];
  return code;
}

const requestSelect = `
  SELECT r.id,r.code,r.request_key,r.customer_id,r.reward_id,r.reward_cost,r.branch_id,r.status,
    r.created_at,r.confirmed_at,r.cancelled_at,r.cancellation_reason,
    rw.name AS reward_name,rw.product_id,p.name AS product_name,
    b.name AS branch_name,c.account_code,a.display_name,
    lr.id AS redemption_id,
    (SELECT COALESCE(points,0) FROM loyalty_available_balances lb WHERE lb.customer_id=r.customer_id) AS points
  FROM loyalty_redemption_requests r
  JOIN loyalty_rewards rw ON rw.id=r.reward_id
  JOIN products p ON p.id=rw.product_id
  JOIN branches b ON b.id=r.branch_id
  JOIN customers c ON c.id=r.customer_id
  JOIN customer_accounts a ON a.customer_id=c.id
  LEFT JOIN loyalty_redemptions lr ON lr.request_id=r.id`;

function mapRequest(row: Row): RedemptionRequest {
  return {
    id: String(row.id),
    code: String(row.code),
    rewardId: String(row.reward_id),
    rewardName: String(row.reward_name),
    rewardCost: Number(row.reward_cost),
    branchId: String(row.branch_id),
    branchName: String(row.branch_name),
    status: String(row.status) as RedemptionStatus,
    createdAt: String(row.created_at),
    confirmedAt: row.confirmed_at === null ? null : String(row.confirmed_at),
    cancelledAt: row.cancelled_at === null ? null : String(row.cancelled_at),
    cancellationReason: row.cancellation_reason === null ? null : String(row.cancellation_reason),
    redemptionId: row.redemption_id === null ? null : String(row.redemption_id),
  };
}

function mapCashier(row: Row): CashierRedemption {
  return {
    requestId: String(row.id),
    code: String(row.code),
    status: String(row.status) as RedemptionStatus,
    customerName: String(row.display_name),
    accountCode: String(row.account_code),
    rewardName: String(row.reward_name),
    rewardCost: Number(row.reward_cost),
    productName: String(row.product_name),
    branchId: String(row.branch_id),
    branchName: String(row.branch_name),
    points: Number(row.points),
    createdAt: String(row.created_at),
    confirmedAt: row.confirmed_at === null ? null : String(row.confirmed_at),
    redemptionId: row.redemption_id === null ? null : String(row.redemption_id),
    canConfirm: row.status === "pending",
  };
}

async function availablePoints(db: Executor, customerId: string) {
  const [row] = await rows(db, "SELECT COALESCE(points,0) AS points FROM loyalty_available_balances WHERE customer_id=?", [customerId]);
  return Number(row?.points ?? 0);
}

async function requestByCode(db: Executor, code: string) {
  const [row] = await rows(db, requestSelect + " WHERE r.code=?", [normalizeRedemptionCode(code)]);
  return row ? mapRequest(row) : null;
}

export async function readCustomerRedemptions(db: Client, customerId: string): Promise<RedemptionRequest[]> {
  const result = await db.execute({
    sql: requestSelect + " WHERE r.customer_id=? ORDER BY r.created_at DESC,r.id DESC LIMIT 20",
    args: [customerId],
  });
  return result.rows.map(mapRequest);
}

export async function readCustomerRewards(db: Client, customerId: string): Promise<RedemptionReward[]> {
  const points = await availablePoints(db, customerId);
  const result = await db.execute({
    sql: `SELECT r.id,r.name,r.points_required,p.name AS product_name
      FROM loyalty_rewards r JOIN products p ON p.id=r.product_id
      WHERE r.active=1 AND p.active=1 ORDER BY r.points_required,r.name`,
    args: [],
  });
  return result.rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    pointsRequired: Number(row.points_required),
    productName: String(row.product_name),
    available: points >= Number(row.points_required),
  }));
}

export async function requestRedemption(db: Client, customerId: string, input: { rewardId: string; branchId: string; key: string }) {
  return write(db, async (tx) => {
    const [prior] = await rows(tx, requestSelect + " WHERE r.request_key=?", [input.key]);
    if (prior) {
      if (String(prior.customer_id) !== customerId) throw new RedemptionError("Esta solicitud ya se usó para otra operación.");
      return mapRequest(prior);
    }

    const [customer] = await rows(tx, "SELECT id FROM customers WHERE id=? AND active=1", [customerId]);
    if (!customer) throw new RedemptionError("La cuenta no está activa.", 403);

    const [reward] = await rows(tx, `SELECT r.id,r.name,r.points_required
      FROM loyalty_rewards r JOIN products p ON p.id=r.product_id
      WHERE r.id=? AND r.active=1 AND p.active=1`, [input.rewardId]);
    if (!reward) throw new RedemptionError("La recompensa no está disponible.", 404);

    const [branch] = await rows(tx, "SELECT id FROM branches WHERE id=? AND active=1", [input.branchId]);
    if (!branch) throw new RedemptionError("La sucursal no está disponible.", 404);

    const points = await availablePoints(tx, customerId);
    const cost = Number(reward.points_required);
    if (points < cost) {
      throw new RedemptionError(`Necesitas ${cost - points} ${cost - points === 1 ? "sello más" : "sellos más"} para esta recompensa.`);
    }

    const [pending] = await rows(tx, "SELECT code FROM loyalty_redemption_requests WHERE customer_id=? AND status='pending'", [customerId]);
    if (pending) throw new RedemptionError("Ya tienes una solicitud pendiente. Preséntala en caja o cancélala antes de crear otra.");

    let code = newCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const [taken] = await rows(tx, "SELECT 1 FROM loyalty_redemption_requests WHERE code=?", [code]);
      if (!taken) break;
      code = newCode();
    }

    const id = randomUUID();
    await tx.execute({
      sql: `INSERT INTO loyalty_redemption_requests(id,code,request_key,customer_id,reward_id,reward_cost,branch_id,status)
        VALUES (?,?,?,?,?,?,?,'pending')`,
      args: [id, code, input.key, customerId, input.rewardId, cost, input.branchId],
    });
    await tx.execute({
      sql: "INSERT INTO loyalty_redemption_audit(id,request_id,event_type,request_key) VALUES (?,?,'requested',?)",
      args: [randomUUID(), id, input.key + ":requested"],
    });

    const saved = await requestByCode(tx, code);
    if (!saved) throw new RedemptionError("No se pudo registrar la solicitud.", 503);
    return saved;
  });
}

export async function cancelRedemption(db: Client, customerId: string, input: { requestId: string; key: string }) {
  return write(db, async (tx) => {
    const [request] = await rows(tx, "SELECT id,status FROM loyalty_redemption_requests WHERE id=? AND customer_id=?", [input.requestId, customerId]);
    if (!request) throw new RedemptionError("No se encontró la solicitud.", 404);
    if (request.status === "cancelled") return { ok: true };
    if (request.status !== "pending") throw new RedemptionError("La solicitud ya fue procesada.", 409);

    const reason = "Cancelada por el cliente";
    await tx.execute({
      sql: "UPDATE loyalty_redemption_requests SET status='cancelled',cancelled_at=CURRENT_TIMESTAMP,cancellation_reason=? WHERE id=?",
      args: [reason, input.requestId],
    });
    await tx.execute({
      sql: `INSERT INTO loyalty_redemption_audit(id,request_id,event_type,request_key,reason)
        VALUES (?,?,'cancelled',?,?)`,
      args: [randomUUID(), input.requestId, input.key + ":cancelled", reason],
    });
    return { ok: true };
  });
}

export async function readCashierRedemption(db: Client, staff: Staff, code: string): Promise<CashierRedemption | null> {
  const [row] = await rows(db, requestSelect + " WHERE r.code=?", [normalizeRedemptionCode(code)]);
  if (!row) return null;
  if (!await canUseBranch(db, staff, String(row.branch_id))) {
    throw new RedemptionError("No tienes acceso a la sucursal de esta recompensa.", 403);
  }
  return mapCashier(row);
}

export async function confirmRedemption(db: Client, staff: Staff, input: { code: string; key: string }): Promise<CashierRedemption> {
  return write(db, async (tx) => {
    const code = normalizeRedemptionCode(input.code);
    const [prior] = await rows(tx, `SELECT lr.id AS redemption_id,q.id AS request_id
      FROM loyalty_redemptions lr JOIN loyalty_redemption_requests q ON q.id=lr.request_id
      WHERE lr.confirmation_key=?`, [input.key]);
    if (prior) {
      if (String(prior.request_id) !== String((await rows(tx, "SELECT id FROM loyalty_redemption_requests WHERE code=?", [code]))[0]?.id ?? "")) {
        throw new RedemptionError("Esta confirmación ya se usó para otra operación.");
      }
      const [existing] = await rows(tx, requestSelect + " WHERE r.code=?", [code]);
      if (!existing) throw new RedemptionError("No se encontró la solicitud.", 404);
      return mapCashier(existing);
    }

    const [request] = await rows(tx, requestSelect + " WHERE r.code=?", [code]);
    if (!request) throw new RedemptionError("No se encontró la solicitud.", 404);
    if (request.status !== "pending") throw new RedemptionError("La solicitud ya fue canjeada o cancelada.", 409);
    if (!await canUseBranch(tx, staff, String(request.branch_id))) {
      throw new RedemptionError("No tienes acceso a la sucursal de esta recompensa.", 403);
    }

    const points = Number(request.points);
    const cost = Number(request.reward_cost);
    if (points < cost) throw new RedemptionError("El cliente ya no tiene sellos suficientes para esta recompensa.", 409);

    const components = await rows(tx, `SELECT i.id,i.name,ri.quantity,b.available_quantity
      FROM recipes r
      JOIN recipe_items ri ON ri.recipe_id=r.id
      JOIN ingredients i ON i.id=ri.ingredient_id
      JOIN branch_inventory_balances b ON b.ingredient_id=i.id AND b.branch_id=?
      WHERE r.product_id=?`, [String(request.branch_id), String(request.product_id)]);
    if (!components.length) throw new RedemptionError("La recompensa no tiene una receta completa.", 503);
    for (const component of components) {
      if (Number(component.available_quantity) < Number(component.quantity)) {
        throw new RedemptionError("Stock insuficiente en la sucursal: " + String(component.name) + ".");
      }
    }

    const redemptionId = randomUUID();
    try {
      await tx.execute({
        sql: `INSERT INTO loyalty_redemptions(id,request_id,confirmation_key,customer_id,reward_id,reward_cost,branch_id,staff_id)
          VALUES (?,?,?,?,?,?,?,?)`,
        args: [redemptionId, request.id, input.key, request.customer_id, request.reward_id, cost, request.branch_id, staff.id],
      });
    } catch (error) {
      const text = String(error);
      if (/UNIQUE/i.test(text)) throw new RedemptionError("La recompensa ya fue canjeada.", 409);
      throw error;
    }

    for (const component of components) {
      const quantity = Number(component.quantity);
      const movementId = randomUUID();
      await tx.execute({
        sql: "INSERT INTO stock_movements(id,ingredient_id,quantity_delta,reason,branch_id) VALUES (?,?,?,?,?)",
        args: [movementId, component.id, -quantity, "loyalty_redemption", request.branch_id],
      });
      await tx.execute({
        sql: "INSERT INTO loyalty_redemption_movements(redemption_id,ingredient_id,movement_id,quantity) VALUES (?,?,?,?)",
        args: [redemptionId, component.id, movementId, quantity],
      });
    }

    await tx.execute({
      sql: "UPDATE loyalty_redemption_requests SET status='confirmed',confirmed_at=CURRENT_TIMESTAMP,confirmed_by=? WHERE id=?",
      args: [staff.id, request.id],
    });
    await tx.execute({
      sql: `INSERT INTO loyalty_redemption_audit(id,request_id,redemption_id,staff_id,event_type,request_key)
        VALUES (?,?,?,?,'confirmed',?)`,
      args: [randomUUID(), request.id, redemptionId, staff.id, input.key + ":confirmed"],
    });

    const [saved] = await rows(tx, requestSelect + " WHERE r.code=?", [code]);
    if (!saved) throw new RedemptionError("No se pudo confirmar el canje.", 503);
    return mapCashier(saved);
  });
}
