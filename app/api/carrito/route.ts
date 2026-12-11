import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { parseCartMutation } from "@/lib/cart/model";
import { CartConflict, changeCart, getCart } from "@/lib/cart/repository";
import { getDatabase } from "@/lib/db/client";

const cookieName = "rosinelda_cart";

function cartId(request: NextRequest) {
  const value = request.cookies.get(cookieName)?.value;
  return value && /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/.test(value) ? value : undefined;
}

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function unavailable() {
  return respond({ error: "El carrito no está disponible en este momento." }, 503);
}

export async function GET(request: NextRequest) {
  try {
    return respond(await getCart(getDatabase(), cartId(request)));
  } catch {
    return unavailable();
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const expectedOrigin = host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin;
  if ((origin && origin !== expectedOrigin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return respond({ error: "Origen no autorizado." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return respond({ error: "Formato de solicitud inválido." }, 415);
  }
  if (Number(request.headers.get("content-length")) > 4096) {
    return respond({ error: "Solicitud demasiado grande." }, 413);
  }

  const mutation = parseCartMutation(await request.json().catch(() => null));
  if (!mutation) return respond({ error: "Revisa los datos solicitados." }, 400);

  try {
    const database = getDatabase();
    if (!database) return unavailable();

    const currentId = cartId(request);
    if (!currentId && (mutation.action === "set-quantity" || mutation.action === "remove")) {
      return respond({ error: "Este ítem ya no está en el carrito." }, 409);
    }

    const id = currentId ?? randomUUID();
    const response = respond(await changeCart(database, id, mutation));
    if (!currentId) response.cookies.set(cookieName, id, {
      httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:" || process.env.VERCEL === "1",
      path: "/", maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (error) {
    if (error instanceof CartConflict) return respond({ error: error.message }, 409);
    return unavailable();
  }
}
