import "server-only";
import { createHmac } from "node:crypto";
import { validIdentity } from "./identity-format";

export function identityDigest(value: string) {
  const demo = process.env.DEMO_IDENTITIES === "1" && process.env.VERCEL_ENV !== "production";
  if (!validIdentity(value, demo) || (demo && !value.startsWith("00"))) return null;
  const secret = process.env.CUSTOMER_IDENTITY_SECRET;
  if (!secret || secret.length < 32) throw new Error("Falta la configuración de identificación.");
  return createHmac("sha256", secret).update("rosinelda-identity:v1:" + value).digest("hex");
}
