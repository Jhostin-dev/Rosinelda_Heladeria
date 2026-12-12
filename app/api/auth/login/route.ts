import { NextRequest, NextResponse } from "next/server";
import { destinationForRole } from "@/lib/auth/access";
import { requestIp, setCustomerSession, setStaffSession } from "@/lib/auth/cookies";
import { CustomerError, login as loginCustomer } from "@/lib/customers/auth";
import { getDatabase } from "@/lib/db/client";
import { loginStaffWithPassword } from "@/lib/pos/accounts";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

const invalidCredentials = "Correo, usuario o contraseña incorrectos.";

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
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("identifier" in body) || !("password" in body)) {
      return json({ error: "Escribe tu correo o usuario y tu contraseña." }, 400);
    }
    const input = body as Record<string, unknown>;
    if (typeof input.identifier !== "string" || typeof input.password !== "string"
      || input.identifier.trim().length < 3 || input.identifier.length > 254 || input.password.length > 128) {
      return json({ error: "Escribe tu correo o usuario y tu contraseña." }, 400);
    }

    const db = getDatabase();
    if (!db) return json({ error: "El acceso no está disponible. Intenta nuevamente." }, 503);
    const ip = requestIp(request) || undefined;
    const staff = await loginStaffWithPassword(db, {
      identifier: input.identifier,
      password: input.password,
      ip,
    });

    if (staff.status === "limited") {
      return json({ error: "Demasiados intentos. Espera 15 minutos antes de volver a intentarlo." }, 429);
    }
    if (staff.status === "ok") {
      const response = json({ ok: true, role: staff.role, destination: destinationForRole(staff.role) });
      setStaffSession(response, request, staff.token);
      return response;
    }
    if (staff.matched) return json({ error: invalidCredentials }, 401);

    try {
      const customer = await loginCustomer(db, { email: input.identifier, password: input.password, ip });
      const response = json({ ok: true, role: "client", destination: destinationForRole("client"), customer: customer.customer });
      setCustomerSession(response, request, customer.token);
      return response;
    } catch (error) {
      if (error instanceof CustomerError && error.status === 429) {
        return json({ error: "Demasiados intentos. Espera 15 minutos antes de volver a intentarlo." }, 429);
      }
      if (error instanceof CustomerError && error.status === 401) {
        return json({ error: invalidCredentials }, 401);
      }
      throw error;
    }
  } catch {
    return json({ error: "El acceso no está disponible. Intenta nuevamente." }, 503);
  }
}
