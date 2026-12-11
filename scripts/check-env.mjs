import "./load-env.mjs";

const errors = [];
const warnings = [];

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) errors.push(name + " es obligatoria.");
  return value;
}

function validateTursoUrl(value) {
  if (!value) return;
  try {
    const url = new URL(value.replace(/^(turso|libsql):/i, "https:"));
    if (url.protocol !== "https:" || !url.hostname.endsWith(".turso.io")
      || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash) {
      errors.push("TURSO_DATABASE_URL debe ser una URL de Turso Cloud sin credenciales ni rutas.");
    }
  } catch {
    errors.push("TURSO_DATABASE_URL no es una URL válida.");
  }
}

validateTursoUrl(required("TURSO_DATABASE_URL"));
const token = required("TURSO_AUTH_TOKEN");
if (token && token.length < 20) errors.push("TURSO_AUTH_TOKEN parece demasiado corto.");

const adminCode = required("POS_ADMIN_CODE");
const cashierCode = required("POS_CASHIER_CODE");
if (adminCode && adminCode.length < 16) errors.push("POS_ADMIN_CODE debe tener al menos 16 caracteres.");
if (cashierCode && cashierCode.length < 16) errors.push("POS_CASHIER_CODE debe tener al menos 16 caracteres.");
if (adminCode && cashierCode && adminCode === cashierCode) errors.push("Los códigos de administración y caja deben ser distintos.");

const tax = process.env.CART_TAX_BPS?.trim();
if (tax && (!/^\d{1,5}$/.test(tax) || Number(tax) > 10_000)) {
  errors.push("CART_TAX_BPS debe ser un entero entre 0 y 10000.");
}

const blob = process.env.BLOB_READ_WRITE_TOKEN?.trim();
if (blob && !blob.startsWith("vercel_blob_rw_")) {
  warnings.push("BLOB_READ_WRITE_TOKEN no tiene el prefijo esperado; verifica el token de Vercel Blob.");
}
if (!blob) warnings.push("BLOB_READ_WRITE_TOKEN no está configurada; las imágenes administradas quedan pendientes.");

for (const key of Object.keys(process.env)) {
  if (/^NEXT_PUBLIC_.*(TURSO|TOKEN|SECRET|POS_|CODE)/i.test(key)) {
    errors.push("No expongas credenciales con prefijo NEXT_PUBLIC_: " + key);
  }
}

if (warnings.length) {
  console.warn("Advertencias:");
  for (const warning of warnings) console.warn("- " + warning);
}
if (errors.length) {
  console.error("Configuración incompleta:");
  for (const error of errors) console.error("- " + error);
  process.exit(1);
}

console.log("Variables privadas válidas: Turso, códigos de caja y configuración complementaria.");
console.log("No se imprimieron valores secretos.");
