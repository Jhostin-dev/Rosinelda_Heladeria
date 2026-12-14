import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { request } from "playwright";
import { connectDemo } from "./video-demo.mjs";
import { loginStaffRequest } from "./staff-login.mjs";

const db = await connectDemo();
const baseURL = "http://127.0.0.1:3964";
const sessions = [];
async function login(role) {
  const context = await request.newContext({ baseURL });
  sessions.push(context);
  await loginStaffRequest({ request: context }, role);
  return context;
}
async function post(context, path, data, status = 200) {
  const response = await context.post(path, { data });
  const body = await response.json();
  assert.equal(response.status(), status, body.error);
  return body;
}

try {
  const cashier = await login("cashier");
  const kitchen = await login("kitchen");
  const view = await (await cashier.get("/api/caja")).json();
  const product = view.products.find(item => item.id === "demo-copa-rosinelda");
  const key = randomUUID();
  const sale = {
    action: "checkout", key, lines: [{ id: product.id, quantity: 1 }], discount: 0,
    customer: "member", customerCode: "DEMO-CLIENTE", branchId: "demo-local-1",
    payment: { method: "card", scenario: "approve" },
    expectedTotal: product.price + Math.floor((product.price * view.taxBps + 5000) / 10000),
  };
  await post(kitchen, "/api/caja", sale, 403);
  const paid = await post(cashier, "/api/caja", sale);
  assert.equal(paid.status, "approved");
  assert.deepEqual(await post(cashier, "/api/caja", sale), paid);
  const [invoice] = (await db.execute({
    sql: "SELECT i.number,i.order_id FROM invoices i JOIN orders o ON o.id=i.order_id WHERE o.checkout_key=?", args: [key],
  })).rows;
  assert(invoice);
  const id = "pos-" + invoice.order_id;
  const board = await (await kitchen.get("/api/caja/pedidos")).json();
  const tickets = board.orders.filter(order => order.id === id);
  assert.equal(tickets.length, 1);
  assert.equal(tickets[0].origin, "pos");
  assert.equal(tickets[0].status, "confirmed");
  assert(!("total" in tickets[0]) && !("customerName" in tickets[0]));
  const path = "/api/caja/pedidos/" + id;
  await post(cashier, path, { action: "preparing" }, 403);
  await post(kitchen, path, { action: "ready" }, 409);
  for (const action of ["preparing","ready"]) {
    const responses = await Promise.all([post(kitchen,path,{ action }),post(kitchen,path,{ action })]);
    assert(responses.every(response => response.order.status === action));
  }
  await post(kitchen, path, { action: "delivered" }, 403);
  await post(cashier, path, { action: "delivered" });
  const [counts] = (await db.execute({
    sql: `SELECT (SELECT COUNT(*) FROM pos_preparation_events WHERE order_id=?1) AS events,
      (SELECT COUNT(*) FROM loyalty_entries WHERE order_id=?1 AND kind='earn') AS stamps,
      (SELECT COUNT(*) FROM order_stock_movements WHERE order_id=?1 AND kind='sale') AS movements`,
    args: [invoice.order_id],
  })).rows;
  assert.deepEqual({ ...counts }, { events: 4, stamps: 1, movements: 3 });
  console.log("Venta y entrega verificadas. Factura DEMO", invoice.number, "un ticket, cuatro estados, un sello y tres consumos.");
} finally {
  for (const session of sessions) await session.dispose();
  db.close();
}
