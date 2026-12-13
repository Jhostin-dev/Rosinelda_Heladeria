import "./load-env.mjs";
import { randomUUID } from "node:crypto";
import { createClient } from "@libsql/client";
import { hashPassword } from "../lib/customers/password";
import { normalizeEmail, validEmail } from "../lib/customers/model";

const env = process.env;
if (env.PROVISION_CONFIRM !== "rosinelda-staff") {
  throw new Error('Define PROVISION_CONFIRM="rosinelda-staff" para confirmar el aprovisionamiento.');
}
const email = normalizeEmail(env.STAFF_EMAIL ?? "");
const username = (env.STAFF_USERNAME ?? "").trim().toLowerCase();
const name = (env.STAFF_NAME ?? "").trim();
const password = env.STAFF_PASSWORD ?? "";
const role = env.STAFF_ROLE;
const organizationId = env.STAFF_ORGANIZATION_ID?.trim() ?? "";
const branches = (env.STAFF_BRANCH_IDS ?? "").split(",").map((value) => value.trim()).filter(Boolean);
if (!validEmail(email)) throw new Error("Configura STAFF_EMAIL válido.");
if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) throw new Error("Configura STAFF_USERNAME válido.");
if (name.length < 2 || name.length > 80) throw new Error("Configura STAFF_NAME de 2 a 80 caracteres.");
if (password.length < 12 || password.length > 128 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
  throw new Error("STAFF_PASSWORD debe tener al menos 12 caracteres, con letras y números.");
}
if (role !== "admin" && role !== "cashier" && role !== "kitchen") throw new Error("STAFF_ROLE debe ser admin, cashier o kitchen.");
if (!organizationId) throw new Error("Configura STAFF_ORGANIZATION_ID.");
if ((role === "cashier" || role === "kitchen") && !branches.length) throw new Error("Un cajero o cocinero requiere al menos una sucursal en STAFF_BRANCH_IDS.");

const rawUrl = env.TURSO_DATABASE_URL?.trim();
const token = env.TURSO_AUTH_TOKEN?.trim();

async function main() {
if (!rawUrl || !token) throw new Error("Configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.");
const url = new URL(rawUrl.replace(/^(libsql|turso):/i, "https:"));
if (url.protocol !== "https:" || !url.hostname.endsWith(".turso.io")) throw new Error("Usa una base Turso Cloud.");
const db = createClient({ url: url.origin, authToken: token });

try {
  const [organization] = (await db.execute({
    sql: "SELECT id FROM organizations WHERE id=? AND active=1", args: [organizationId],
  })).rows;
  if (!organization) throw new Error("La organización no existe o está inactiva.");

  const [taken] = (await db.execute({
    sql: "SELECT 1 FROM staff_accounts WHERE email=? COLLATE NOCASE OR username=? COLLATE NOCASE",
    args: [email, username],
  })).rows;
  if (taken) throw new Error("El correo o usuario ya están registrados.");
  const [customer] = (await db.execute({
    sql: "SELECT 1 FROM customer_accounts WHERE email=? COLLATE NOCASE", args: [email],
  })).rows;
  if (customer) throw new Error("Ese correo pertenece a una cuenta de cliente.");

  if (branches.length) {
    const found = await db.execute({
      sql: `SELECT id FROM branches WHERE organization_id=? AND active=1 AND id IN (${branches.map(() => "?").join(",")})`,
      args: [organizationId, ...branches],
    });
    if (found.rows.length !== new Set(branches).size) throw new Error("Una sucursal no existe, está inactiva o pertenece a otra organización.");
  }

  const admins = await db.execute({
    sql: `SELECT s.id,a.email FROM staff_accounts a JOIN staff_users s ON s.id=a.staff_id
      JOIN staff_organizations so ON so.staff_id=s.id
      WHERE so.organization_id=? AND COALESCE(s.job_role,s.role)='admin' AND s.active=1`,
    args: [organizationId],
  });
  let actorId: string | null = null;
  if (!admins.rows.length) {
    if (env.PROVISION_BOOTSTRAP !== "1") {
      throw new Error("No existe un administrador. Define PROVISION_BOOTSTRAP=1 solo para la cuenta inicial.");
    }
  } else {
    const actorEmail = normalizeEmail(env.PROVISION_ACTOR_EMAIL ?? "");
    const actor = admins.rows.find((row) => String(row.email) === actorEmail);
    if (!actor) throw new Error("Define PROVISION_ACTOR_EMAIL con un administrador activo de la organización.");
    actorId = String(actor.id);
  }

  const id = randomUUID();
  const passwordHash = await hashPassword(password);
  const tx = await db.transaction("write");
  try {
    await tx.execute({
      sql: "INSERT INTO staff_users(id,auth_subject,role,active,job_role) VALUES(?,?,?,1,?)",
      args: [id, "staff:" + id, role === "kitchen" ? "cashier" : String(role), role === "kitchen" ? "kitchen" : null],
    });
    await tx.execute({
      sql: "INSERT INTO staff_accounts(staff_id,email,username,password_hash,display_name) VALUES(?,?,?,?,?)",
      args: [id, email, username, passwordHash, name],
    });
    await tx.execute({
      sql: "INSERT INTO staff_organizations(staff_id,organization_id,display_name) VALUES(?,?,?)",
      args: [id, organizationId, name],
    });
    for (const branch of new Set(branches)) {
      await tx.execute({
        sql: `INSERT INTO staff_branch_assignments(staff_id,branch_id,organization_id,active,updated_by)
          VALUES(?,?,?,1,?)`,
        args: [id, branch, organizationId, actorId ?? id],
      });
    }
    await tx.execute({
      sql: "INSERT INTO staff_account_audit(id,staff_id,event_type,actor_id,note) VALUES(?,?,'created',?,?)",
      args: [randomUUID(), id, actorId, "Aprovisionamiento inicial"],
    });
    if (env.PROVISION_DEMO_ISOLATION === "1") {
      await tx.execute({
        sql: "INSERT INTO environment_markers(key,value) VALUES('profile','demo-isolated') ON CONFLICT(key) DO NOTHING",
        args: [],
      });
    }
    await tx.commit();
  } catch (error) {
    if (!tx.closed) await tx.rollback();
    throw error;
  }

  console.log(JSON.stringify({ created: true, id, email, username, name, role, branches }, null, 2));
} finally {
  db.close();
}
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
