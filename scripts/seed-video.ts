import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { connectDemo } from "./video-demo.mjs";
import { checkout, currentTax, voidInvoice } from "../lib/pos/sales";
import { totals, type Payment } from "../lib/pos/model";
import { openShift, closeShift } from "../lib/cash/shifts";
import { updateInventory } from "../lib/admin/inventory";
import { createExpense } from "../lib/finance/expenses";
import { requestRedemption, confirmRedemption } from "../lib/loyalty/service";
import { hashPassword } from "../lib/customers/password";
import { changeCart } from "../lib/cart/repository";
import { createPublicOrder, updatePublicOrder, updatePreparation } from "../lib/public-orders/service";

function key(name: string) {
  const hash = createHash("sha256").update("vibethon-v1/" + name).digest("hex");
  return hash.slice(0,8) + "-" + hash.slice(8,12) + "-4" + hash.slice(13,16) + "-a" + hash.slice(17,20) + "-" + hash.slice(20,32);
}

async function seed() {
  assert(process.argv.includes("--demo"), "Requiere --demo");
  const db = await connectDemo();
  const branchId = "demo-local-1";
  const second = "demo-local-2";
  const product = "demo-copa-rosinelda";
  const customerId = "demo-pos-cliente";
  const read = async (sql: string, ...args: string[]) => (await db.execute({ sql, args })).rows[0];
  try {
    assert(await read("SELECT 1 FROM schema_migrations WHERE name='022_pos_preparation.sql'"));
    const findStaff = async (role: string) => String((await read("SELECT staff_id FROM staff_accounts WHERE email=?", process.env["DEMO_" + role + "_EMAIL"]!)).staff_id);
    const admin = { id: await findStaff("ADMIN"), role: "admin" as const };
    const cashier = { id: await findStaff("CASHIER"), role: "cashier" as const };
    const kitchen = { id: await findStaff("KITCHEN"), role: "kitchen" as const };
    assert(await read("SELECT 1 FROM customer_accounts WHERE customer_id=? AND email=?", customerId, process.env.DEMO_CLIENT_EMAIL!));
    const cup = await read("SELECT price_cents FROM products WHERE id=? AND active=1 AND is_demo=1", product);
    assert(cup && cup.price_cents === 450);
    await db.batch([
      "INSERT INTO environment_markers(key,value) VALUES ('video-v1',CURRENT_TIMESTAMP) ON CONFLICT(key) DO NOTHING",
      "UPDATE products SET requires_preparation=1 WHERE is_demo=1 AND id IN ('demo-copa-rosinelda','1109672e-3967-40d5-90e9-aa2bf4941a3f','8b439031-1053-4af2-a7b1-0bbb8d146337') AND requires_preparation=0",
    ], "write");
    const anchor = Date.parse(String((await read("SELECT value FROM environment_markers WHERE key='video-v1'")).value).replace(" ","T") + "Z");
    const stamp = (days: number) => new Date(anchor - days * 86400000).toISOString().slice(0,19).replace("T"," ");
    for (const [index, name] of ["Alba Mora", "Leo Prado"].entries()) {
      const id = "demo-video-" + index;
      await db.batch([
        {sql:"INSERT INTO customers(id,account_code,created_at) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING",args:[id,"CLUB-VID" + index,stamp(23)]},
        {sql:`INSERT INTO customer_accounts(customer_id,email,display_name,password_hash,created_at)
          VALUES(?,?,?,?,?) ON CONFLICT(customer_id) DO NOTHING`,args:[id,id + "@example.invalid",name,await hashPassword(randomUUID()),stamp(23)]},
      ],"write");
    }
    const supplies = [
      ["demo-vainilla","g",5000],["demo-vaso","unidad",60],["demo-salsa","g",1200],
      ["admin-item-24b80c4f","g",450],["admin-item-877a1133","g",350],
    ] as const;
    for (const [ingredient,unit,amount] of supplies) {
      if (!await read("SELECT 1 FROM ingredients WHERE id=? AND unit=?",ingredient,unit)) continue;
      for (const action of ["receive","waste","transfer"]) {
        const form = new FormData();
        const quantity = action === "receive" ? amount : action === "waste" ? 1 : 5;
        const reason = {receive:"Recepción de insumos",waste:"Control de calidad",transfer:"Reposición del segundo local"}[action];
        for (const [field,value] of Object.entries({branch:branchId,toBranch:second,action,unit,ingredient,
          amount:String(quantity),key:key(action + ingredient),reason:reason + " · Demo"})) form.set(field,value);
        await updateInventory(db,admin,form);
      }
    }
    console.log("Inventario demo verificado.");
    const rate = await currentTax(db);
    for (const [index,days] of [20,17,14,12,10,8,6,5,4,3,2,1,0].entries()) {
      const saleKey = key("history-" + index);
      const branch = index === 2 || index === 6 ? second : branchId;
      const quantity = index % 3 + 1;
      const discount = index % 4 === 0 ? 50 : 0;
      const payment: Payment = index % 3 === 0 ? {method:"cash",tendered:2000}
        : index % 3 === 1 ? {method:"transfer",reference:"VID26-" + index} : {method:"card",scenario:"approve"};
      const expectedTotal = totals(450 * quantity,discount,rate.bps).total;
      const customerCode = index < 10 ? "DEMO-CLIENTE" : "CLUB-VID" + (index % 2);
      const result = await checkout(db, admin, {key:saleKey,branchId:branch,customer:"member",customerCode,
        lines:[{id:product,quantity}],discount,payment,expectedTotal});
      assert.equal(result.status,"approved");
      const {id,status} = await read("SELECT o.id,t.status FROM orders o JOIN pos_preparation t ON o.id=t.order_id WHERE o.checkout_key=?",saleKey);
      const orderId = String(id);
      if (index === 11) {
        await voidInvoice(db,admin,result.invoiceId,key("void"),"Cambio de pedido · Demo");
      } else if (days > 0) {
        const steps = ["confirmed","preparing","ready","delivered"];
        for (let i = steps.indexOf(String(status)) + 1; i > 0 && i < steps.length; i++) {
          await updatePreparation(db,admin,orderId,steps[i]);
        }
      }
      // Solo las operaciones históricas del lote sintético comparten la fecha simulada.
      if (days > 0) {
        const date = stamp(days);
        const history = [
          "UPDATE orders SET created_at=? WHERE id=?",
          "UPDATE invoices SET issued_at=? WHERE order_id=?",
          "UPDATE invoice_voids SET voided_at=? WHERE invoice_id IN (SELECT id FROM invoices WHERE order_id=?)",
          "UPDATE payment_attempts SET created_at=? WHERE order_id=?",
          "UPDATE payments SET created_at=? WHERE order_id=?",
          "UPDATE loyalty_entries SET created_at=? WHERE order_id=?",
          "UPDATE order_audit_events SET created_at=? WHERE order_id=?",
          "UPDATE pos_preparation SET created_at=? WHERE order_id=?",
          "UPDATE pos_preparation_events SET created_at=? WHERE order_id=?",
          "UPDATE stock_movements SET created_at=? WHERE id IN (SELECT movement_id FROM order_stock_movements WHERE order_id=?)",
        ];
        await db.batch(history.map(sql => ({sql,args:[date,orderId]})), "write");
      }
      console.log("Venta histórica",index+1);
    }
    const request = await requestRedemption(db, customerId, {key:key("reward"),branchId,rewardId:"demo-recompensa-helado"});
    await confirmRedemption(db,admin,{code:request.code,key:key("redeemed")});
    for (const [index,category] of ["Frutas","Empaques","Transporte","Limpieza"].entries()) {
      const date = new Date(anchor - 5*3600000 - index*3*86400000).toISOString().slice(0,10);
      await createExpense(db,admin,{key:key("expense"+index),branchId,category,description:["Fresas del día","Vasos para llevar","Entrega de insumos","Jabón y paños"][index],
        amount:[840,1250,500,325][index],method:"transfer",date});
    }
    const shift = await openShift(db,admin,{branchId:second,staffId:admin.id,openingCash:2000,key:key("training"),note:"Turno de práctica"});
    const total = totals(450,0,rate.bps).total;
    const sample = await checkout(db,admin,{key:key("shift-sale"),customer:"final",branchId:second,
      payment:{method:"cash",tendered:1000},lines:[{id:product,quantity:1}],discount:0,expectedTotal:total});
    assert.equal(sample.status,"approved");
    await closeShift(db,admin,{shiftId:shift.id,key:key("close-training"),countedCash:2000+total,notes:"Arqueo de práctica"});
    if (!await read("SELECT 1 FROM cash_shifts WHERE staff_id=? AND branch_id=? AND status='open'",cashier.id,branchId)) {
      const prior = await read("SELECT COUNT(*) AS n FROM cash_shifts WHERE staff_id=? AND branch_id=?", cashier.id,branchId);
      await openShift(db,admin,{branchId,staffId:cashier.id,openingCash:3000,key:key("recording"+prior.n),note:"Turno de grabación"});
    }
    for (const [index,flavor] of ["demo-chocolate","demo-fresa","demo-vainilla","demo-chocolate"].entries()) {
      const orderKey = key("pickup"+index);
      let order = await read("SELECT id,status FROM public_orders WHERE order_key=?",orderKey);
      if (!order) {
        const cartId = randomUUID();
        const cart = await changeCart(db,cartId,{action:"add-custom",presentation:index%2 ? "demo-cono":"demo-copa",
          flavor,toppings:[index%2 ? "demo-chispas":"demo-salsa"],quantity:index%2+1});
        await createPublicOrder(db,{cartId,customerId,branchId,key:orderKey,expectedTotal:cart.total,paymentMethod:"card",fulfillment:"pickup"});
        order = await read("SELECT id,status FROM public_orders WHERE order_key=?",orderKey);
      }
      const states = ["pending","confirmed","preparing","ready"];
      for (let i=states.indexOf(String(order.status))+1; i>0 && i<=index; i++) {
        await updatePublicOrder(db,i===1 ? cashier : kitchen,String(order.id),i===1 ? "confirm" : states[i]);
      }
    }
    assert.equal((await db.execute("PRAGMA foreign_key_check")).rows.length,0);
    console.log("Escenario listo. Turnos, gastos, canje, entregas y pedidos verificados.");
  } finally {
    db.close();
  }
}

seed().catch(error => {
  console.error(error instanceof Error ? error.message : "Error de carga");
  process.exitCode = 1;
});
