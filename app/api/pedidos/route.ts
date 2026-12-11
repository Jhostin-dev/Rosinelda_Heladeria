import { NextRequest, NextResponse } from "next/server";
import { cartCookie } from "@/lib/cart/model";
import { customerCookie, readSession } from "@/lib/customers/auth";
import { getDatabase } from "@/lib/db/client";
import { validFulfillment, validPaymentMethod, validPublicOrderKey } from "@/lib/public-orders/model";
import { CheckoutError, createPublicOrder } from "@/lib/public-orders/service";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failed(error: unknown) {
  if (error instanceof CheckoutError) return json({ error: error.message }, error.status);
  return json({ error: "No se pudo registrar el pedido. Intenta nuevamente." }, 503);
}

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,64}$/.test(value);
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const expectedOrigin = host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin;
  if ((origin && origin !== expectedOrigin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "Origen no autorizado." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Formato de solicitud inválido." }, 415);
  }
  if (Number(request.headers.get("content-length")) > 8192) {
    return json({ error: "Solicitud demasiado grande." }, 413);
  }

  try {
    const db = getDatabase();
    if (!db) return json({ error: "Configura Turso Cloud para registrar pedidos." }, 503);
    const customer = await readSession(db, request.cookies.get(customerCookie)?.value);
    const cartId = request.cookies.get(cartCookie)?.value;
    if (!cartId || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/.test(cartId)) {
      return json({ error: "Tu carrito está vacío o expiró." }, 400);
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return json({ error: "Solicitud inválida." }, 400);
    const input = body as Record<string, unknown>;
    if (!validPublicOrderKey(input.key) || !validId(input.branchId) || !validFulfillment(input.fulfillment)
      || !validPaymentMethod(input.paymentMethod) || typeof input.expectedTotal !== "number"
      || !Number.isInteger(input.expectedTotal) || input.expectedTotal < 0 || input.expectedTotal > 10_000_000_000) {
      return json({ error: "Revisa la sucursal, la entrega y el total del pedido." }, 400);
    }
    if (input.deliveryNote !== undefined && typeof input.deliveryNote !== "string") {
      return json({ error: "La referencia de entrega no es válida." }, 400);
    }
    if (input.guestName !== undefined && typeof input.guestName !== "string") {
      return json({ error: "El nombre de contacto no es válido." }, 400);
    }
    if (input.guestEmail !== undefined && typeof input.guestEmail !== "string") {
      return json({ error: "El correo de contacto no es válido." }, 400);
    }

    const order = await createPublicOrder(db, {
      key: input.key,
      cartId,
      customerId: customer?.id ?? null,
      guestName: input.guestName as string | undefined,
      guestEmail: input.guestEmail as string | undefined,
      branchId: input.branchId,
      fulfillment: input.fulfillment,
      deliveryNote: input.deliveryNote as string | undefined,
      paymentMethod: input.paymentMethod,
      expectedTotal: input.expectedTotal,
    });
    return json({ ok: true, order });
  } catch (error) {
    return failed(error);
  }
}
