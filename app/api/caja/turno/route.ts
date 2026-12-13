import { NextRequest, NextResponse } from "next/server";
import { validBranchIdentifier } from "@/lib/branches/model";
import { closeShift, listShifts, openShift, ShiftError } from "@/lib/cash/shifts";
import { getDatabase } from "@/lib/db/client";
import { authenticate, posCookie } from "@/lib/pos/auth";
import { validKey } from "@/lib/pos/model";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failed(error: unknown) {
  if (error instanceof ShiftError) return json({ error: error.message }, error.status);
  return json({ error: "El turno de caja no está disponible. Intenta nuevamente." }, 503);
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    if (!db) return json({ error: "Configura Turso Cloud para consultar turnos." }, 503);
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Abre una sesión de caja." }, 401);
    if (staff.role === "kitchen") return json({ error: "La cocina no gestiona turnos de caja." }, 403);
    const branchId = request.nextUrl.searchParams.get("branchId") ?? undefined;
    if (branchId && !validBranchIdentifier(branchId)) return json({ error: "Sucursal inválida." }, 400);
    return json(await listShifts(db, staff, branchId));
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const allowed = host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin;
  if ((origin && origin !== allowed) || request.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "Origen no autorizado." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Formato de solicitud inválido." }, 415);
  }
  if (Number(request.headers.get("content-length")) > 4096) return json({ error: "Solicitud demasiado grande." }, 413);

  try {
    const db = getDatabase();
    if (!db) return json({ error: "Configura Turso Cloud para operar turnos." }, 503);
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Abre una sesión de caja." }, 401);
    if (staff.role === "kitchen") return json({ error: "La cocina no gestiona turnos de caja." }, 403);
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("action" in body)) return json({ error: "Solicitud inválida." }, 400);
    const input = body as Record<string, unknown>;

    if (input.action === "open") {
      if (!validBranchIdentifier(input.branchId) || !validBranchIdentifier(input.staffId) || !validKey(input.key)
        || typeof input.openingCash !== "number" || !Number.isInteger(input.openingCash)
        || (input.note !== undefined && typeof input.note !== "string")) {
        return json({ error: "Revisa el cajero, la sucursal, el fondo inicial y la solicitud." }, 400);
      }
      const shift = await openShift(db, staff, {
        branchId: input.branchId, staffId: input.staffId, openingCash: input.openingCash, key: input.key, note: input.note as string | undefined,
      });
      return json({ ok: true, shift });
    }

    if (input.action === "close") {
      if (!validKey(input.shiftId) || !validKey(input.key)
        || typeof input.countedCash !== "number" || !Number.isInteger(input.countedCash)
        || (input.notes !== undefined && typeof input.notes !== "string")) {
        return json({ error: "Revisa el turno, el efectivo contado y la solicitud." }, 400);
      }
      const shift = await closeShift(db, staff, {
        shiftId: input.shiftId, countedCash: input.countedCash, key: input.key, notes: input.notes as string | undefined,
      });
      return json({ ok: true, shift });
    }

    return json({ error: "Solicitud inválida." }, 400);
  } catch (error) {
    return failed(error);
  }
}
