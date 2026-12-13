import { NextRequest, NextResponse } from "next/server";
import { validBranchIdentifier } from "@/lib/branches/model";
import { listBranches, readBranch, setBranchAssignment } from "@/lib/branches/repository";
import { getDatabase } from "@/lib/db/client";
import { authenticate, posCookie } from "@/lib/pos/auth";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function unavailable() {
  return json({ error: "El acceso a sucursales no está disponible. Intenta nuevamente." }, 503);
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    if (!db) return unavailable();
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Inicia sesión con tu cuenta de personal." }, 401);
    if (staff.role === "kitchen") return json({ error: "La cocina no administra sucursales." }, 403);
    const branchId = request.nextUrl.searchParams.get("branchId");
    if (branchId === null) {
      const access = await listBranches(db, staff);
      return access ? json(access) : json({ error: "Tu cuenta no pertenece a una organización activa." }, 403);
    }

    if (!validBranchIdentifier(branchId)) return json({ error: "Identificador de sucursal inválido." }, 400);
    const detail = await readBranch(db, staff, branchId);
    return detail ? json(detail) : json({ error: "No tienes acceso a esta sucursal." }, 403);
  } catch {
    return unavailable();
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const allowed = host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin;
  if ((origin && origin !== allowed) || request.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "Origen no autorizado." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return json({ error: "Formato de solicitud inválido." }, 415);
  }

  try {
    const db = getDatabase();
    if (!db) return unavailable();
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Inicia sesión con tu código de personal." }, 401);
    if (staff.role !== "admin") return json({ error: "Solo administración puede cambiar las asignaciones." }, 403);

    const data: unknown = await request.json().catch(() => null);
    if (!data || typeof data !== "object" || !("branchId" in data) || !("staffId" in data) || !("active" in data)
      || !validBranchIdentifier(data.branchId) || !validBranchIdentifier(data.staffId) || typeof data.active !== "boolean") {
      return json({ error: "Revisa la sucursal, el cajero y el estado de la asignación." }, 400);
    }

    const changed = await setBranchAssignment(db, staff, data.branchId, data.staffId, data.active);
    return changed ? json({ ok: true }) : json({ error: "No tienes permiso para esa asignación." }, 403);
  } catch {
    return unavailable();
  }
}
