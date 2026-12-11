import "server-only";
import { identityDigest } from "./identity";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import type { Client, Transaction } from "@libsql/client/web";
import {
  nameProblem,
  normalizeEmail,
  passwordProblem,
  validEmail,
  type CustomerSession,
} from "./model";
import { hashPassword, verifyMissingAccount, verifyPassword } from "./password";

export const customerCookie = "rosinelda_customer";
export const customerSessionSeconds = 30 * 24 * 60 * 60;

export class CustomerError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

type Credentials = { email: string; password: string };
type LoginInput = Credentials & { ip?: string };
type SessionResult = { token: string; customer: CustomerSession };
type Executor = Pick<Client, "execute"> | Pick<Transaction, "execute">;

const membershipAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function hashToken(token: string) {
  return createHash("sha256").update("rosinelda-customer-session:" + token).digest("hex");
}

function hashEmail(email: string) {
  return createHash("sha256").update("rosinelda-customer-login:" + normalizeEmail(email)).digest("hex");
}

function hashIp(ip: string) {
  return createHash("sha256").update("rosinelda-customer-ip:" + ip).digest("hex");
}

function newToken() {
  return randomBytes(32).toString("hex");
}

function membershipCode() {
  let code = "ROS-";
  for (let index = 0; index < 6; index++) code += membershipAlphabet[randomInt(membershipAlphabet.length)];
  return code;
}

function expiresAt() {
  return new Date(Date.now() + customerSessionSeconds * 1000).toISOString();
}

function errorDetails(error: unknown) {
  const record = typeof error === "object" && error ? error as Record<string, unknown> : {};
  return { code: String(record.code ?? ""), message: String(record.message ?? error) };
}

async function insertSession(db: Executor, token: string, customerId: string) {
  await db.execute({
    sql: "INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES (?,?,?)",
    args: [hashToken(token), customerId, expiresAt()],
  });
}

export async function createAccount(db: Client, input: { name: string; email: string; password: string; identity: string; ip?: string }): Promise<SessionResult> {
  const digest = identityDigest(input.identity);
  if (!digest) throw new CustomerError("Escribe una cédula ecuatoriana válida.");
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  const nameIssue = nameProblem(name);
  if (nameIssue) throw new CustomerError(nameIssue);
  if (!validEmail(email)) throw new CustomerError("Escribe un correo electrónico válido.");
  const passwordIssue = passwordProblem(input.password);
  if (passwordIssue) throw new CustomerError(passwordIssue);

  const emailHash = hashEmail(email);
  const ipHash = input.ip ? hashIp(input.ip) : null;
  if (ipHash) {
    const attempts = await db.execute({
      sql: `SELECT COUNT(*) AS count FROM customer_registration_attempts
        WHERE ip_hash=? AND created_at > datetime('now','-15 minutes')`,
      args: [ipHash],
    });
    if (Number(attempts.rows[0]?.count ?? 0) >= 20) {
      throw new CustomerError("Demasiados registros desde esta conexión. Espera 15 minutos.", 429);
    }
  }

  const passwordHash = await hashPassword(input.password);
  for (let attempt = 0; attempt < 5; attempt++) {
    const tx = await db.transaction("write");
    try {
      const id = randomUUID();
      const accountCode = membershipCode();
      const token = newToken();
      await tx.execute({ sql: "INSERT INTO customers(id,account_code) VALUES (?,?)", args: [id, accountCode] });
      await tx.execute({
        sql: "INSERT INTO customer_accounts(customer_id,email,display_name,password_hash,identity_digest) VALUES (?,?,?,?,?)",
        args: [id, email, name, passwordHash, digest],
      });
      await insertSession(tx, token, id);
      await tx.execute({
        sql: "INSERT INTO customer_registration_attempts(id,email_hash,ip_hash,successful) VALUES (?,?,?,1)",
        args: [randomUUID(), emailHash, ipHash],
      });
      await tx.execute({
        sql: "DELETE FROM customer_registration_attempts WHERE created_at < datetime('now','-7 days')",
        args: [],
      });
      await tx.commit();
      return {
        token,
        customer: { id, name, email, accountCode, createdAt: new Date().toISOString() },
      };
    } catch (error) {
      if (!tx.closed) await tx.rollback();
      const { code, message } = errorDetails(error);
      if (/UNIQUE/i.test(code) || /UNIQUE constraint failed/i.test(message)) {
        if (message.includes("customer_accounts.email")) throw new CustomerError("No se pudo registrar la cuenta con esos datos.", 409);
        if (message.includes("customers.account_code") && attempt < 4) continue;
        throw new CustomerError("No se pudo registrar la cuenta con esos datos.", 409);
      }
      throw error;
    }
  }
  throw new CustomerError("No se pudo crear la cuenta. Inténtalo de nuevo.", 503);
}

export async function login(db: Client, input: LoginInput): Promise<SessionResult> {
  const email = normalizeEmail(input.email);
  if (!validEmail(email) || typeof input.password !== "string" || input.password.length > 128) {
    throw new CustomerError("Correo o contraseña incorrectos.", 401);
  }

  const emailHash = hashEmail(email);
  const ipHash = input.ip ? hashIp(input.ip) : null;
  const [emailAttempts, ipAttempts] = await db.batch([
    {
      sql: `SELECT COUNT(*) AS count FROM customer_login_attempts
        WHERE email_hash=? AND successful=0 AND created_at > datetime('now','-15 minutes')`,
      args: [emailHash],
    },
    ipHash ? {
      sql: `SELECT COUNT(*) AS count FROM customer_login_attempts
        WHERE ip_hash=? AND successful=0 AND created_at > datetime('now','-15 minutes')`,
      args: [ipHash],
    } : { sql: "SELECT 0 AS count", args: [] },
  ], "read");
  if (Number(emailAttempts.rows[0]?.count ?? 0) >= 5 || Number(ipAttempts.rows[0]?.count ?? 0) >= 20) {
    throw new CustomerError("Demasiados intentos. Espera 15 minutos antes de volver a intentarlo.", 429);
  }

  const found = await db.execute({
    sql: `SELECT a.customer_id,a.password_hash,a.display_name,a.email,c.account_code,c.created_at
      FROM customer_accounts a JOIN customers c ON c.id=a.customer_id AND c.active=1
      WHERE a.email=?`,
    args: [email],
  });
  const row = found.rows[0];
  const valid = row
    ? await verifyPassword(input.password, String(row.password_hash))
    : await verifyMissingAccount(input.password);

  await db.execute({
    sql: "INSERT INTO customer_login_attempts(id,email_hash,ip_hash,successful) VALUES (?,?,?,?)",
    args: [randomUUID(), emailHash, ipHash, valid ? 1 : 0],
  });
  if (!valid || !row) throw new CustomerError("Correo o contraseña incorrectos.", 401);

  const customerId = String(row.customer_id);
  const token = newToken();
  await db.batch([
    { sql: "DELETE FROM customer_sessions WHERE customer_id=? AND expires_at <= ?", args: [customerId, new Date().toISOString()] },
    {
      sql: "INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES (?,?,?)",
      args: [hashToken(token), customerId, expiresAt()],
    },
    { sql: "UPDATE customer_accounts SET last_login_at=CURRENT_TIMESTAMP WHERE customer_id=?", args: [customerId] },
    { sql: "DELETE FROM customer_login_attempts WHERE created_at < datetime('now','-7 days')", args: [] },
  ], "write");

  return {
    token,
    customer: {
      id: customerId,
      name: String(row.display_name),
      email: String(row.email),
      accountCode: String(row.account_code),
      createdAt: String(row.created_at),
    },
  };
}

export async function readSession(db: Client, token?: string): Promise<CustomerSession | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const result = await db.execute({
    sql: `SELECT c.id,c.account_code,c.created_at,a.display_name,a.email
      FROM customer_sessions s
      JOIN customers c ON c.id=s.customer_id AND c.active=1
      JOIN customer_accounts a ON a.customer_id=c.id
      WHERE s.token_hash=? AND s.expires_at > ?`,
    args: [hashToken(token), new Date().toISOString()],
  });
  const row = result.rows[0];
  return row ? {
    id: String(row.id),
    name: String(row.display_name),
    email: String(row.email),
    accountCode: String(row.account_code),
    createdAt: String(row.created_at),
  } : null;
}

export async function logout(db: Client, token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  await db.execute({ sql: "DELETE FROM customer_sessions WHERE token_hash=?", args: [hashToken(token)] });
}
