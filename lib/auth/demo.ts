import "server-only";
import type { Client } from "@libsql/client/web";
import { demoCapabilities, isDemoMarker } from "./demo-policy";

function configured(value: string | undefined) {
  return Boolean(value?.trim());
}

export function demoClientCredentials() {
  if (!configured(process.env.DEMO_CLIENT_PASSWORD)) return null;
  return {
    email: process.env.DEMO_CLIENT_EMAIL?.trim() || "cliente@demo.rosinelda",
    password: process.env.DEMO_CLIENT_PASSWORD ?? "",
  };
}

export function demoStaffCredentials(role: "admin" | "cashier" | "kitchen") {
  const prefix = role === "admin" ? "DEMO_ADMIN" : role === "cashier" ? "DEMO_CASHIER" : "DEMO_KITCHEN";
  if (!configured(process.env[prefix + "_PASSWORD"])) return null;
  const email = process.env[prefix + "_EMAIL"]?.trim()
    || (role === "admin" ? "admin@demo.rosinelda" : role === "cashier" ? "cajero@demo.rosinelda" : "cocina@demo.rosinelda");
  return email ? { email, password: process.env[prefix + "_PASSWORD"]! } : null;
}

export async function demoAccess(db: Client) {
  if (process.env.VERCEL_ENV === "production") return { client: false, staff: false, kitchen: false };
  const capabilities = demoCapabilities({
    databaseUrl: process.env.TURSO_DATABASE_URL,
    unified: process.env.DEMO_UNIFIED_LOGIN,
    staff: process.env.DEMO_STAFF_LOGIN,
  });
  if (!capabilities.client) return { client: false, staff: false, kitchen: false };
  let markerValue: string | null = null;
  try {
    const [marker] = (await db.execute({
      sql: "SELECT value FROM environment_markers WHERE key='profile'",
      args: [],
    })).rows;
    markerValue = marker?.value === undefined ? null : String(marker.value);
  } catch {
    return { client: false, staff: false, kitchen: false };
  }
  if (!isDemoMarker(markerValue)) {
    return { client: false, staff: false, kitchen: false };
  }
  const staff = capabilities.staff && configured(process.env.DEMO_ADMIN_PASSWORD)
    && configured(process.env.DEMO_CASHIER_PASSWORD);
  return {
    client: configured(process.env.DEMO_CLIENT_PASSWORD),
    staff,
    kitchen: staff && configured(process.env.DEMO_KITCHEN_PASSWORD),
  };
}
