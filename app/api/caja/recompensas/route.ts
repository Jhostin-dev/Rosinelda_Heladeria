import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/db/client";
import { validRedemptionCode, validRedemptionKey } from "@/lib/loyalty/model";
import {
  confirmRedemption,
  readCashierRedemption,
  RedemptionError,
} from "@/lib/loyalty/service";
import { authenticate, posCookie } from "@/lib/pos/auth";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failed(error: unknown) {
  if (error instanceof RedemptionError) return json({ error: error.message }, error.status);
  return json({ error: "El canje no está disponible. Intenta nuevamente." }, 503);
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    if (!db) return json({ error: "Configura Turso Cloud para consultar el canje." }, 503);
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Abre una sesión de caja." }, 401);
    if (staff.role === "kitchen") return json({ error: "La cocina no gestiona recompensas." }, 403);

    const code = request.nextUrl.searchParams.get("codigo");
    if (code === null) return json({ error: "Escribe el código de la solicitud." }, 400);
    if (!validRedemptionCode(code)) return json({ error: "Código de solicitud inválido." }, 400);
    const redemption = await readCashierRedemption(db, staff, code);
    return redemption ? json({ request: redemption }) : json({ error: "No se encontró la solicitud." }, 404);
  } catch (error) {
    return failed(error);
  }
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
  if (Number(request.headers.get("content-length")) > 4096) {
    return json({ error: "Solicitud demasiado grande." }, 413);
  }

  try {
    const db = getDatabase();
    if (!db) return json({ error: "Configura Turso Cloud para confirmar el canje." }, 503);
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Abre una sesión de caja." }, 401);
    if (staff.role === "kitchen") return json({ error: "La cocina no gestiona recompensas." }, 403);

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("action" in body)) return json({ error: "Solicitud inválida." }, 400);
    const input = body as Record<string, unknown>;
    if (input.action !== "confirm" || !validRedemptionCode(input.code) || !validRedemptionKey(input.key)) {
      return json({ error: "Revisa el código y la confirmación." }, 400);
    }

    const redemption = await confirmRedemption(db, staff, { code: input.code, key: input.key });
    return json({ ok: true, request: redemption });
  } catch (error) {
    return failed(error);
  }
}
