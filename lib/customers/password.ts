import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

const parameters = { N: 16_384, r: 8, p: 1 } as const;
const keyLength = 64;
const maxmem = 64 * 1024 * 1024;
const storedPrefix = "scrypt";

function derive(password: string, salt: Buffer, options: { N: number; r: number; p: number }) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, keyLength, { ...options, maxmem }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, parameters);
  return [storedPrefix, parameters.N, parameters.r, parameters.p, salt.toString("hex"), key.toString("hex")].join("$");
}

function parse(stored: string) {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== storedPrefix) return null;
  const [prefix, n, r, p, salt, hash] = parts;
  if (prefix !== storedPrefix || n !== String(parameters.N) || r !== String(parameters.r) || p !== String(parameters.p)) return null;
  if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(hash)) return null;
  return { salt: Buffer.from(salt, "hex"), hash: Buffer.from(hash, "hex") };
}

export async function verifyPassword(password: string, stored: string) {
  const parsed = parse(stored);
  if (!parsed) return false;
  const key = await derive(password, parsed.salt, parameters);
  return key.length === parsed.hash.length && timingSafeEqual(key, parsed.hash);
}

const dummySalt = Buffer.from("5d0d9f48b6a94a8e9d6a2c0f1e3b7a4c", "hex");

export async function verifyMissingAccount(password: string) {
  await derive(password, dummySalt, parameters);
  return false;
}
