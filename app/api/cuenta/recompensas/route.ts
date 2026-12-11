import { NextRequest, NextResponse } from "next/server";
import { listActiveBranches } from "@/lib/branches/repository";
import { customerCookie, readSession } from "@/lib/customers/auth";
import { getCustomerPoints } from "@/lib/customers/repository";
import { getDatabase } from "@/lib/db/client";
import { validRedemptionKey } from "@/lib/loyalty/model";
import {
  cancelRedemption,
  readCustomerRedemptions,
  readCustomerRewards,
  RedemptionError,
  requestRedemption,
} from "@/lib/loyalty/service";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failed(error: unknown) {
  if (error instanceof RedemptionError) return json({ error: error.message }, error.status);
  return json({ error: "Las recompensas no están disponibles. Intenta nuevamente." }, 503);
}

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,64}$/.test(value);
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    if (!db) return json({ error: "Configura Turso Cloud para consultar las recompensas." }, 503);
    const customer = await readSession(db, request.cookies.get(customerCookie)?.value);
    if (!customer) return json({ error: "Inicia sesión para consultar tus recompensas." }, 401);

    const [points, rewards, branches, requests] = await Promise.all([
      getCustomerPoints(db, customer.id),
      readCustomerRewards(db, customer.id),
      listActiveBranches(db),
      readCustomerRedemptions(db, customer.id),
    ]);
    return json({ points, rewards, branches, requests });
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
    if (!db) return json({ error: "Configura Turso Cloud para consultar las recompensas." }, 503);
    const customer = await readSession(db, request.cookies.get(customerCookie)?.value);
    if (!customer) return json({ error: "Inicia sesión para consultar tus recompensas." }, 401);

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("action" in body)) return json({ error: "Solicitud inválida." }, 400);
    const input = body as Record<string, unknown>;

    if (input.action === "request") {
      if (!validId(input.rewardId) || !validId(input.branchId) || !validRedemptionKey(input.key)) {
        return json({ error: "Revisa la recompensa, la sucursal y la solicitud." }, 400);
      }
      const saved = await requestRedemption(db, customer.id, {
        rewardId: input.rewardId,
        branchId: input.branchId,
        key: input.key,
      });
      return json({ ok: true, request: saved });
    }

    if (input.action === "cancel") {
      if (!validId(input.requestId) || !validRedemptionKey(input.key)) {
        return json({ error: "Revisa la solicitud a cancelar." }, 400);
      }
      await cancelRedemption(db, customer.id, { requestId: input.requestId, key: input.key });
      return json({ ok: true });
    }

    return json({ error: "Solicitud inválida." }, 400);
  } catch (error) {
    return failed(error);
  }
}
