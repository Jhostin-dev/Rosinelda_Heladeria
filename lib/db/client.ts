import "server-only";
import type { Client } from "@tursodatabase/serverless/compat";
import { openDatabase } from "./config.mjs";

let client: Client | null = null;

export function getDatabase() {
  client ??= openDatabase();
  return client;
}
