import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/db/client";
import { authenticate, posCookie } from "@/lib/pos/auth";
import { listStaffPublicOrders } from "@/lib/public-orders/service";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    if (!db) return json({ error: "Configura Turso Cloud para consultar pedidos." }, 503);
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Abre una sesión de personal." }, 401);
    const orders = await listStaffPublicOrders(db, staff);
    if (staff.role === "kitchen") {
      return json({ role: staff.role, orders: orders
        .filter((order) => ["confirmed", "preparing", "ready"].includes(order.status))
        .map(({ id, code, origin, status, createdAt, branchName, itemsLabel, units, itemCount, fulfillment }) =>
          ({ id, code, origin, status, createdAt, branchName, itemsLabel, units, itemCount, fulfillment })) });
    }
    return json({ orders, role: staff.role });
  } catch {
    return json({ error: "No se pudieron consultar los pedidos." }, 503);
  }
}
