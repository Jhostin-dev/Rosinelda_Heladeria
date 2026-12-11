import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import "./load-env.mjs";

const privateNames = [
  "TURSO_DATABASE_URL",
  "TURSO_AUTH_TOKEN",
  "POS_ADMIN_CODE",
  "POS_CASHIER_CODE",
  "BLOB_READ_WRITE_TOKEN",
];
const secrets = privateNames
  .map((name) => ({ name, value: process.env[name]?.trim() ?? "" }))
  .filter((item) => item.value.length >= 8);

for (const key of Object.keys(process.env)) {
  if (/^NEXT_PUBLIC_.*(TURSO|TOKEN|SECRET|POS_|CODE)/i.test(key)) {
    throw new Error("Variable privada con prefijo NEXT_PUBLIC_: " + key);
  }
}

async function listFiles(root) {
  let info;
  try {
    info = await stat(root);
  } catch {
    return [];
  }
  if (!info.isDirectory()) return [root];
  const entries = await readdir(root, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    files.push(...await listFiles(join(root, entry.name)));
  }
  return files;
}

const roots = [".next/static", "public"];
const files = (await Promise.all(roots.map(listFiles))).flat();
assert(files.length > 0, "Ejecuta npm run build antes de revisar los archivos del navegador.");

const found = [];
for (const file of files) {
  const content = await readFile(file);
  for (const secret of secrets) {
    if (content.includes(Buffer.from(secret.value))) found.push(secret.name + " en " + file);
  }
}

assert.equal(found.length, 0, "Credenciales privadas encontradas en archivos públicos: " + found.join(", "));
console.log(JSON.stringify({
  checkedFiles: files.length,
  checkedPrivateValues: secrets.map((secret) => secret.name),
  exposedValues: 0,
}, null, 2));
