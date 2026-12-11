import { createClient } from "@tursodatabase/serverless/compat";

/** @returns {import("@tursodatabase/serverless/compat").Client | null} */
export function openDatabase() {
  const databaseUrl = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (!databaseUrl && !authToken) return null;
  if (!databaseUrl || !authToken) throw new Error("Configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.");

  const url = new URL(databaseUrl.replace(/^(turso|libsql):/i, "https:"));
  if (url.protocol !== "https:" || !url.hostname.endsWith(".turso.io")
    || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("TURSO_DATABASE_URL debe apuntar a una base de Turso Cloud.");
  }

  return createClient({ url: url.origin, authToken });
}
