import { createClient } from "@libsql/client";

/** @returns {import("@libsql/client").Client | null} */
export function openDatabase() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url) return null;

  if (url.startsWith("file:")) {
    if (process.env.VERCEL === "1") throw new Error("Vercel requiere una base Turso remota.");
    return createClient({ url });
  }

  if (!/^(libsql|https):\/\//.test(url) || !authToken) {
    throw new Error("Configura una URL segura y TURSO_AUTH_TOKEN.");
  }

  return createClient({ url, authToken });
}
