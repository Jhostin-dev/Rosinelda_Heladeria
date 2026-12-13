import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";
import { loginStaffRequest } from "./staff-login.mjs";

assert(process.argv.includes("--demo"), "La prueba escribe turnos, gastos y ventas ficticias. Usa la base de demostración y añade --demo.");
const base = new URL(process.argv.find((value) => /^https?:\/\//.test(value)) ?? "http://localhost:3000");
assert(base.protocol === "https:" || ["127.0.0.1", "localhost"].includes(base.hostname));
const db = openDatabase();
assert(db, "Configura Turso Cloud antes de ejecutar la prueba.");

const local2 = "demo-local-2";
const emptyBranch = "demo-local-empty-finance";
const screenshots = process.env.FINANCE_SCREENSHOTS_DIR;
const query = async (sql, args = []) => (await db.execute({ sql, args })).rows;
const slots = (count) => new Array(count).fill("?").join(",");
const local2Stock = async () => Object.fromEntries((await query(`SELECT ingredient_id,available_quantity
  FROM branch_inventory_balances WHERE branch_id=? AND ingredient_id IN ('demo-vaso','demo-vainilla','demo-salsa')
  ORDER BY ingredient_id`, [local2])).map((row) => [row.ingredient_id, row.available_quantity]));
const today = String((await query("SELECT date('now','-5 hours') AS day"))[0].day);
const shiftKeys = [randomUUID()];
const saleKeys = new Set();
const expenseKeys = [randomUUID()];
let browser;
let admin;
let cashier;
let shiftId = null;
let invoiceId = null;
let expenseId = null;
let publicOrderId = null;
let pendingPublicOrderId = null;
let publicTotal = 0;
let publicTax = 0;
let step = "preparación";

async function json(context, path, status, data) {
  const response = data === undefined
    ? await context.request.get(path)
    : await context.request.post(path, { data });
  assert.equal(response.status(), status, path + " debe responder HTTP " + status);
  return response.json();
}

async function report(context, extra = "") {
  return json(context, "/api/finanzas?from=" + today + "&to=" + today + extra, 200);
}

function branch(reportData, id) {
  return reportData.branchComparison.find((item) => item.id === id);
}

function delta(after, before, key) {
  return after[key] - before[key];
}

async function screen(page, file) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: join(screenshots, file), fullPage: true, animations: "disabled" });
}

async function cleanup() {
  if (admin && invoiceId) {
    const [order] = await query("SELECT status FROM orders WHERE id=(SELECT order_id FROM invoices WHERE id=?)", [invoiceId]);
    if (order?.status === "paid") {
      await admin.request.post("/api/caja", { data: { action: "void", invoiceId, key: randomUUID(), reason: "Limpieza de prueba financiera" } });
    }
  }
  if (admin && expenseId) {
    const [expense] = await query("SELECT status FROM expenses WHERE id=?", [expenseId]);
    if (expense?.status === "active") {
      await admin.request.post("/api/finanzas/gastos", { data: {
        action: "void", id: expenseId, key: randomUUID(), reason: "Limpieza de prueba financiera",
      } });
    }
  }

  const shiftRows = await query(`SELECT id FROM cash_shifts WHERE open_key IN (${slots(shiftKeys.length)})`, shiftKeys);
  const shiftIds = shiftRows.map((row) => String(row.id));
  const expenseRows = await query(`SELECT id FROM expenses WHERE expense_key IN (${slots(expenseKeys.length)})`, expenseKeys);
  const expenseIds = expenseRows.map((row) => String(row.id));
  const tx = await db.transaction("write");
  try {
    if (shiftIds.length) {
      const list = slots(shiftIds.length);
      await tx.execute({ sql: `UPDATE orders SET shift_id=NULL WHERE shift_id IN (${list})`, args: shiftIds });
      await tx.execute({ sql: `DELETE FROM cash_shift_events WHERE shift_id IN (${list})`, args: shiftIds });
      await tx.execute({ sql: `DELETE FROM cash_shifts WHERE id IN (${list})`, args: shiftIds });
    }
    if (expenseIds.length) {
      const list = slots(expenseIds.length);
      await tx.execute({ sql: `DELETE FROM expense_audit_events WHERE expense_id IN (${list})`, args: expenseIds });
      await tx.execute({ sql: `DELETE FROM expenses WHERE id IN (${list})`, args: expenseIds });
    }
    for (const id of [publicOrderId, pendingPublicOrderId].filter(Boolean)) {
      await tx.execute({ sql: "DELETE FROM public_order_payments WHERE order_id=?", args: [id] });
      await tx.execute({ sql: "DELETE FROM public_orders WHERE id=?", args: [id] });
    }
    await tx.commit();
  } catch (error) {
    if (!tx.closed) await tx.rollback();
    throw error;
  }
}

try {
  browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined, headless: true });
  admin = await browser.newContext({ baseURL: base.origin });
  cashier = await browser.newContext({ baseURL: base.origin });

  step = "sesión y permisos administrativos";
  await json(admin, "/api/finanzas", 401);
  await json(admin, "/api/admin/dashboard", 401);
  await json(admin, "/api/finanzas/export?format=csv", 401);
  await loginStaffRequest(admin, "admin");
  await loginStaffRequest(cashier, "cashier");
  await json(cashier, "/api/finanzas", 403);
  await json(cashier, "/api/admin/dashboard", 403);
  await json(admin, "/api/admin/dashboard?branchId=foreign-dashboard", 403);
  await json(admin, "/api/admin/dashboard?period=custom&from=2026-02-30&to=2026-03-03", 400);
  await json(cashier, "/api/finanzas/gastos", 403, {
    action: "create", key: randomUUID(), branchId: local2, category: "Prueba",
    description: "Gasto no autorizado", amount: 100, method: "cash", date: today,
  });
  await json(admin, "/api/finanzas?branchId=" + emptyBranch, 403);

  const initial = await report(admin);
  const dashboardPath = "/api/admin/dashboard?period=today&branchId=" + local2;
  const overviewBefore = await json(admin, dashboardPath, 200);
  const yesterdayPath = "/api/admin/dashboard?period=yesterday&branchId=" + local2;
  const yesterdayBefore = await json(admin, yesterdayPath, 200);

  step = "apertura de turno idempotente en Local 2";
  const [adminAccount] = (await db.execute({
    sql: `SELECT s.id FROM staff_accounts a JOIN staff_users s ON s.id=a.staff_id WHERE a.email=? COLLATE NOCASE`,
    args: [process.env.DEMO_ADMIN_EMAIL],
  })).rows;
  assert(adminAccount?.id, "La cuenta demo de administración debe existir.");
  const opened = await json(admin, "/api/caja/turno", 200, {
    action: "open", branchId: local2, staffId: String(adminAccount.id), openingCash: 10000, key: shiftKeys[0], note: "Turno de prueba financiera",
  });
  shiftId = opened.shift.id;
  assert.equal(opened.shift.status, "open");
  assert.equal(opened.shift.branchId, local2);
  assert.equal(opened.shift.openingCash, 10000);
  const replay = await json(admin, "/api/caja/turno", 200, {
    action: "open", branchId: local2, staffId: String(adminAccount.id), openingCash: 10000, key: shiftKeys[0], note: "Turno de prueba financiera",
  });
  assert.equal(replay.shift.id, shiftId);
  assert.equal((await query("SELECT COUNT(*) AS count FROM cash_shifts WHERE open_key=?", [shiftKeys[0]]))[0].count, 1);

  step = "venta en efectivo atribuida a Local 2 y a su turno";
  const view = await json(admin, "/api/caja?branchId=" + local2, 200);
  assert.equal(view.branchId, local2);
  const product = view.products.find((item) => item.id === "demo-copa-rosinelda");
  assert(product, "La demo necesita la Copa Rosinelda.");
  const discount = 50;
  const baseAmount = product.price - discount;
  const expectedTotal = baseAmount + Math.floor((baseAmount * view.taxBps + 5000) / 10000);
  const stockBefore = await local2Stock();
  const saleKey = randomUUID();
  saleKeys.add(saleKey);
  const sale = await json(admin, "/api/caja", 200, {
    action: "checkout", key: saleKey, branchId: local2,
    lines: [{ id: product.id, quantity: 1 }], discount, expectedTotal,
    customer: "final", payment: { method: "cash", tendered: 5000 },
  });
  assert.equal(sale.status, "approved");
  invoiceId = sale.invoiceId;
  const [savedSale] = await query(`SELECT o.branch_id,o.shift_id,o.status,o.total_cents,o.tax_cents,o.discount_cents
    FROM orders o WHERE o.checkout_key=?`, [saleKey]);
  assert.equal(savedSale.branch_id, local2);
  assert.equal(savedSale.shift_id, shiftId);
  assert.equal(savedSale.status, "paid");
  const stockAfterSale = await local2Stock();
  assert.equal(stockAfterSale["demo-vaso"], stockBefore["demo-vaso"] - 1);
  assert.equal(stockAfterSale["demo-vainilla"], stockBefore["demo-vainilla"] - 80);
  assert.equal(stockAfterSale["demo-salsa"], stockBefore["demo-salsa"] - 12);
  const invoice = (await json(admin, "/api/caja?factura=" + invoiceId, 200)).invoice;
  assert.equal(invoice.branchId, local2);
  assert.equal(invoice.total, expectedTotal);

  step = "gasto auditado, idempotente y limitado a administración";
  const expensePayload = {
    action: "create", key: expenseKeys[0], branchId: local2, category: "Insumos de prueba",
    description: "Gasto ficticio de prueba financiera", amount: 1000, method: "cash", date: today,
  };
  const created = await json(admin, "/api/finanzas/gastos", 200, expensePayload);
  expenseId = created.expense.id;
  const repeated = await json(admin, "/api/finanzas/gastos", 200, expensePayload);
  assert.equal(repeated.expense.id, expenseId);
  assert.equal((await query("SELECT COUNT(*) AS count FROM expenses WHERE expense_key=?", [expenseKeys[0]]))[0].count, 1);
  assert.equal((await query("SELECT COUNT(*) AS count FROM expense_audit_events WHERE expense_id=?", [expenseId]))[0].count, 1);

  const concurrentKey = randomUUID();
  expenseKeys.push(concurrentKey);
  const concurrentPayload = {
    action: "create", key: concurrentKey, branchId: local2, category: "Insumos concurrentes",
    description: "Gasto concurrente de prueba", amount: 200, method: "card", date: today,
  };
  const [firstConcurrent, secondConcurrent] = await Promise.all([
    admin.request.post("/api/finanzas/gastos", { data: concurrentPayload }),
    admin.request.post("/api/finanzas/gastos", { data: concurrentPayload }),
  ]);
  assert.equal(firstConcurrent.status(), 200);
  assert.equal(secondConcurrent.status(), 200);
  const concurrentExpense = (await firstConcurrent.json()).expense;
  assert.equal((await secondConcurrent.json()).expense.id, concurrentExpense.id);
  assert.equal((await query("SELECT COUNT(*) AS count FROM expenses WHERE expense_key=?", [concurrentKey]))[0].count, 1);
  assert.equal((await query("SELECT COUNT(*) AS count FROM expense_audit_events WHERE expense_id=?", [concurrentExpense.id]))[0].count, 1);
  await json(admin, "/api/finanzas/gastos", 200, {
    action: "void", id: concurrentExpense.id, key: randomUUID(), reason: "Cierre de prueba concurrente",
  });

  step = "pedido público sin duplicar ingresos de caja";
  publicOrderId = "finance-public-" + randomUUID();
  const publicOrderKey = randomUUID();
  const publicCode = "PED-FIN-" + randomUUID().slice(0, 8).toUpperCase();
  const publicSubtotal = 500;
  publicTax = Math.floor((publicSubtotal * view.taxBps + 5000) / 10000);
  publicTotal = publicSubtotal + publicTax;
  await db.execute({
    sql: `INSERT INTO public_orders(id,order_key,code,guest_name,branch_id,fulfillment,status,payment_method,payment_status,
      tax_bps,subtotal_cents,tax_cents,total_cents,inventory_state,created_at,confirmed_at)
      VALUES (?,?,?,?,?,'pickup','confirmed','card','authorized',?,?,?,?,'none',?,?)`,
    args: [publicOrderId, publicOrderKey, publicCode, "Invitado Finanzas", local2, view.taxBps, publicSubtotal, publicTax, publicTotal,
      today + "T04:59:59Z", today + "T05:00:00Z"],
  });
  await db.execute({
    sql: "INSERT INTO public_order_payments(order_id,amount_cents,method,status) VALUES (?,?,'card','authorized')",
    args: [publicOrderId, publicTotal],
  });
  pendingPublicOrderId = "finance-cash-" + randomUUID();
  await db.batch([
    {
      sql: `INSERT INTO public_orders(id,order_key,code,guest_name,branch_id,fulfillment,status,payment_method,payment_status,
        tax_bps,subtotal_cents,tax_cents,total_cents,confirmed_at)
        VALUES (?,?,?,?,?,'pickup','confirmed','cash','pending',?,?,?,?,CURRENT_TIMESTAMP)`,
      args: [pendingPublicOrderId, randomUUID(), "PED-CASH-" + randomUUID(), "Invitado ficticio", local2, view.taxBps, publicSubtotal, publicTax, publicTotal],
    },
    {
      sql: "INSERT INTO public_order_payments(order_id,amount_cents,method,status) VALUES (?,?,'cash','pending')",
      args: [pendingPublicOrderId, publicTotal],
    },
  ], "write");
  const [posDuplicate] = await query("SELECT COUNT(*) AS count FROM orders WHERE checkout_key=? OR id=?", [publicOrderKey, publicOrderId]);
  assert.equal(posDuplicate.count, 0, "El pedido público no debe crear una venta de caja paralela.");

  step = "dashboard con ventas, IVA, descuentos, gastos, pedido público y turno";
  const afterSale = await report(admin);
  const afterBranch = branch(afterSale, local2);
  const initialBranch = branch(initial, local2);
  assert.equal(delta(afterBranch, initialBranch, "paidCount"), 1);
  assert.equal(delta(afterBranch, initialBranch, "onlineCount"), 1);
  assert.equal(delta(afterBranch, initialBranch, "net"), expectedTotal + publicTotal);
  assert.equal(delta(afterBranch, initialBranch, "paidTax"), invoice.tax);
  assert.equal(delta(afterBranch, initialBranch, "onlineTax"), publicTax);
  assert.equal(delta(afterBranch, initialBranch, "paidDiscount"), discount);
  assert.equal(delta(afterBranch, initialBranch, "expenses"), 1000);
  assert.equal(delta(afterBranch, initialBranch, "operatingResult"), expectedTotal - invoice.tax - 1000 + publicTotal - publicTax);
  assert.equal(delta(afterSale.totals, initial.totals, "net"), expectedTotal + publicTotal);
  assert.equal(delta(afterSale.totals, initial.totals, "onlineCount"), 1);
  assert.equal(delta(afterSale.totals.payments, initial.totals.payments, "cash"), expectedTotal);
  assert.equal(delta(afterSale.totals.payments, initial.totals.payments, "card"), publicTotal);
  const overview = await json(admin, dashboardPath, 200);
  assert.equal(delta(overview.sales.period, overviewBefore.sales.period, "cents"), expectedTotal + publicTotal);
  assert.equal(delta(overview.sales.period, overviewBefore.sales.period, "count"), 2);
  assert.equal(delta(overview.sales.onlineCashPending, overviewBefore.sales.onlineCashPending, "cents"), publicTotal);
  assert.deepEqual(overview.sales.byBranch.map((item) => item.id), [local2]);
  assert.deepEqual((await json(admin, yesterdayPath, 200)).sales.period, yesterdayBefore.sales.period);
  assert.equal(overview.timeZone, "America/Guayaquil");
  const day = afterSale.daily.find((item) => item.period === today && item.id === local2);
  assert(day, "El dashboard debe incluir el día y la sucursal.");
  assert.equal(day.net - (initial.daily.find((item) => item.period === today && item.id === local2)?.net ?? 0), expectedTotal + publicTotal);
  const monthKey = today.slice(0, 7);
  const month = afterSale.monthly.find((item) => item.period === monthKey && item.id === local2);
  assert(month, "El dashboard debe incluir el mes y la sucursal.");
  assert.equal(month.net - (initial.monthly.find((item) => item.period === monthKey && item.id === local2)?.net ?? 0), expectedTotal + publicTotal);
  const shiftView = afterSale.shifts.find((item) => item.id === shiftId);
  assert.equal(shiftView.status, "open");
  assert.equal(afterSale.expenses.some((item) => item.id === expenseId), true);

  step = "exportación CSV y PDF";
  const csv = await admin.request.get("/api/finanzas/export?from=" + today + "&to=" + today + "&format=csv");
  assert.equal(csv.status(), 200);
  assert.match(csv.headers()["content-type"], /text\/csv/);
  const csvText = await csv.text();
  assert.match(csvText, /Reporte administrativo de demostración/);
  assert.match(csvText, /Local 2/);
  const pdf = await admin.request.get("/api/finanzas/export?from=" + today + "&to=" + today + "&format=pdf");
  assert.equal(pdf.status(), 200);
  assert.match(pdf.headers()["content-type"], /application\/pdf/);
  assert.equal((await pdf.body()).subarray(0, 4).toString(), "%PDF");
  await json(cashier, "/api/finanzas/export?format=csv", 403);

  step = "interfaz administrativa y turno en Local 2";
  const financePage = await admin.newPage();
  financePage.setDefaultTimeout(12000);
  await financePage.setViewportSize({ width: 1440, height: 1000 });
  await financePage.goto("/admin?period=today&branchId=" + local2);
  await financePage.getByRole("heading", { name: "Resumen operativo" }).waitFor();
  await screen(financePage, "dashboard-operativo-escritorio.png");
  await financePage.goto("/admin/finanzas");
  await financePage.getByRole("heading", { name: "Dashboard financiero", exact: true }).waitFor();
  await financePage.getByRole("heading", { name: /Comparación por sucursal/ }).waitFor();
  await financePage.getByRole("heading", { name: /Gastos auditados/ }).waitFor();
  await screen(financePage, "finanzas-escritorio.png");
  await financePage.setViewportSize({ width: 390, height: 844 });
  assert(await financePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screen(financePage, "finanzas-movil.png");
  await financePage.goto("/caja/turno");
  await financePage.getByRole("heading", { name: "Turno de caja", exact: true }).waitFor();
  await financePage.getByText("Turno abierto", { exact: true }).waitFor();
  assert(await financePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screen(financePage, "turno-caja-movil.png");
  const forbidden = await cashier.newPage();
  await forbidden.goto("/admin/finanzas");
  await forbidden.waitForURL(/\/caja$/);
  await forbidden.close();
  await financePage.close();

  step = "cierre de turno con efectivo esperado y diferencia";
  // El efectivo web pendiente se muestra aparte y no pertenece al turno de caja.
  const expectedCash = 10000 + expectedTotal - 1000;
  const closeKey = randomUUID();
  const closed = await json(admin, "/api/caja/turno", 200, {
    action: "close", shiftId, countedCash: expectedCash, key: closeKey, notes: "Cierre de prueba financiera",
  });
  assert.equal(closed.shift.status, "closed");
  assert.equal(closed.shift.expectedCash, expectedCash);
  assert.equal(closed.shift.countedCash, expectedCash);
  assert.equal(closed.shift.difference, 0);
  const closeReplay = await json(admin, "/api/caja/turno", 200, {
    action: "close", shiftId, countedCash: expectedCash, key: closeKey, notes: "Cierre de prueba financiera",
  });
  assert.equal(closeReplay.shift.id, shiftId);
  assert.equal(closeReplay.shift.difference, 0);
  assert.equal((await query("SELECT COUNT(*) AS count FROM cash_shift_events WHERE shift_id=?", [shiftId]))[0].count, 2);
  const closedReport = await report(admin);
  assert.equal(closedReport.shifts.find((item) => item.id === shiftId).difference, 0);

  await db.execute({ sql: "DELETE FROM public_order_payments WHERE order_id=?", args: [publicOrderId] });
  await db.execute({ sql: "DELETE FROM public_orders WHERE id=?", args: [publicOrderId] });
  publicOrderId = null;
  const afterPublicRemoval = await report(admin);
  assert.equal(delta(branch(afterPublicRemoval, local2), initialBranch, "net"), expectedTotal);
  assert.equal(delta(branch(afterPublicRemoval, local2), initialBranch, "onlineCount"), 0);

  step = "anulación de venta y gasto con auditoría";
  await json(admin, "/api/caja", 200, { action: "void", invoiceId, key: randomUUID(), reason: "Anulación de prueba financiera" });
  assert.deepEqual(await local2Stock(), stockBefore);
  const afterVoid = await report(admin);
  const voidBranch = branch(afterVoid, local2);
  assert.equal(delta(voidBranch, initialBranch, "net"), 0);
  assert.equal(delta(voidBranch, initialBranch, "voided"), expectedTotal);
  assert.equal(delta(voidBranch, initialBranch, "voidCount"), 1);
  assert.equal(delta(voidBranch, initialBranch, "operatingResult"), -1000);
  assert.equal(delta(afterVoid.totals.payments, initial.totals.payments, "cash"), 0);

  const voidPayload = { action: "void", id: expenseId, key: randomUUID(), reason: "Anulación de gasto de prueba" };
  await json(admin, "/api/finanzas/gastos", 200, voidPayload);
  const voidReplay = await json(admin, "/api/finanzas/gastos", 200, { ...voidPayload, key: randomUUID() });
  assert.equal(voidReplay.expense.status, "void");
  assert.equal((await query("SELECT COUNT(*) AS count FROM expense_audit_events WHERE expense_id=?", [expenseId]))[0].count, 2);
  const afterExpenseVoid = await report(admin);
  assert.equal(delta(branch(afterExpenseVoid, local2), initialBranch, "expenses"), 0);
  assert.equal(delta(branch(afterExpenseVoid, local2), initialBranch, "operatingResult"), 0);
  assert.equal(afterExpenseVoid.expenses.find((item) => item.id === expenseId)?.status, "void");
  assert.equal((await query("PRAGMA foreign_key_check")).length, 0);

  console.log("Finanzas: permisos, sucursales, turnos, gastos auditados, reporte diario/mensual, CSV/PDF y anulaciones verificados.");
} catch (error) {
  console.error("La prueba falló en " + step + ".");
  if (error instanceof Error) console.error(error.message.split("\n").slice(0, 6).join("\n"));
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("No se pudieron limpiar los datos de prueba: " + (error instanceof Error ? error.message : error));
    process.exitCode = 1;
  } finally {
    await browser?.close();
    db.close();
  }
}
