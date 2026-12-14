import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/db/client";
import { authenticate, posCookie } from "@/lib/pos/auth";
import { CheckoutError, updatePreparation, updatePublicOrder } from "@/lib/public-orders/service";

const actions = new Set(["confirm", "preparing", "ready", "delivered", "cancel"]);

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failed(error: unknown) {
  if (error instanceof CheckoutError) return json({ error: error.message }, error.status);
  return json({ error: "No se pudo actualizar el pedido. Intenta nuevamente." }, 503);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const expectedOrigin = host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin;
  if ((origin && origin !== expectedOrigin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "Origen no autorizado." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Formato de solicitud inválido." }, 415);
  }

  try {
    const { id } = await params;
    if (!/^[\w-]{1,64}$/.test(id)) return json({ error: "Pedido inválido." }, 400);
    const db = getDatabase();
    if (!db) return json({ error: "Configura Turso Cloud para actualizar pedidos." }, 503);
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Abre una sesión de personal." }, 401);

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("action" in body) || !actions.has(String(body.action))) {
      return json({ error: "Acción de pedido inválida." }, 400);
    }
    const input = body as Record<string, unknown>;
    const action = String(input.action);
    if (staff.role === "kitchen" && action !== "preparing" && action !== "ready") {
      return json({ error: "Cocina solo puede iniciar la preparación o marcar un pedido listo." }, 403);
    }
    if (id.startsWith("pos-")) {
      return json({ ok: true, order: await updatePreparation(db, staff, id.slice(4), action) });
    }
    const note = typeof input.note === "string" ? input.note.trim() : "";
    if (note.length > 200) return json({ error: "La observación no puede superar los 200 caracteres." }, 400);
    const order = await updatePublicOrder(db, staff, id, action, note);
    if (!order) throw new CheckoutError("Pedido no encontrado.", 404);
    return json({ ok: true, order: staff.role === "kitchen" ? { id, code: order.code, status: order.status } : order });
  } catch (error) {
    return failed(error);
  }
}
