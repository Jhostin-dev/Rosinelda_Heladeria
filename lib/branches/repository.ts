import "server-only";
import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client/web";
import type { Staff } from "@/lib/pos/auth";
import { legacyBranchId, type Branch, type BranchAccess, type BranchDetail } from "./model";

const membership = `
  FROM staff_organizations so
  JOIN staff_users s ON s.id=so.staff_id AND s.active=1
  JOIN organizations o ON o.id=so.organization_id AND o.active=1
`;

const visibleBranches = `
  SELECT b.id,b.code,b.name,b.active
  ${membership}
  JOIN branches b ON b.organization_id=so.organization_id
  WHERE so.staff_id=? AND (
    COALESCE(s.job_role,s.role)='admin' OR (
      COALESCE(s.job_role,s.role) IN ('cashier','kitchen') AND b.active=1 AND EXISTS (
        SELECT 1 FROM staff_branch_assignments a
        WHERE a.staff_id=so.staff_id AND a.branch_id=b.id AND a.active=1
      )
    )
  )
`;

function branchFrom(row: Row): Branch {
  return { id: String(row.id), code: String(row.code), name: String(row.name), active: row.active === 1 };
}

export async function listBranches(db: Client, staff: Staff): Promise<BranchAccess | null> {
  const [identity, branches] = await db.batch([
    { sql: `SELECT so.organization_id,o.name AS organization,so.display_name,COALESCE(s.job_role,s.role) AS role ${membership} WHERE so.staff_id=?`, args: [staff.id] },
    { sql: visibleBranches + " ORDER BY b.code", args: [staff.id] },
  ], "read");
  const [actor] = identity.rows;
  if (!actor) return null;
  const role = String(actor.role);
  return {
    organization: String(actor.organization),
    organizationId: String(actor.organization_id),
    staff: String(actor.display_name),
    role: role === "admin" || role === "kitchen" ? role : "cashier",
    branches: branches.rows.map(branchFrom),
  };
}

export async function readBranch(db: Client, staff: Staff, branchId: string): Promise<BranchDetail | null> {
  const [found, roster] = await db.batch([
    { sql: visibleBranches + " AND b.id=?", args: [staff.id, branchId] },
    {
      sql: `SELECT target.staff_id,target.display_name,COALESCE(cashier.job_role,cashier.role) AS role,COALESCE(a.active,0) AS assigned
        ${membership}
        JOIN branches b ON b.organization_id=so.organization_id AND b.id=?
        JOIN staff_organizations target ON target.organization_id=so.organization_id
        JOIN staff_users cashier ON cashier.id=target.staff_id AND cashier.active=1
          AND COALESCE(cashier.job_role,cashier.role) IN ('cashier','kitchen')
        LEFT JOIN staff_branch_assignments a ON a.staff_id=target.staff_id AND a.branch_id=b.id
        WHERE so.staff_id=? AND COALESCE(s.job_role,s.role)='admin'
        ORDER BY target.display_name,target.staff_id`,
      args: [branchId, staff.id],
    },
  ], "read");
  if (!found.rows.length) return null;
  return {
    branch: branchFrom(found.rows[0]),
    cashiers: roster.rows.map((row) => ({
      id: String(row.staff_id), name: String(row.display_name),
      role: String(row.role) === "kitchen" ? "kitchen" : "cashier",
      assigned: row.assigned === 1,
    })),
  };
}

export async function canUseBranch(db: Pick<Client, "execute">, staff: Staff, branchId: string) {
  const result = await db.execute({
    sql: visibleBranches + " AND b.id=? AND b.active=1",
    args: [staff.id, branchId],
  });
  return result.rows.length > 0;
}

export async function canUseLegacyPos(db: Pick<Client, "execute">, staff: Staff) {
  return canUseBranch(db, staff, legacyBranchId);
}

export async function listActiveBranches(db: Pick<Client, "execute">) {
  const result = await db.execute({
    sql: "SELECT id,code,name FROM branches WHERE active=1 ORDER BY code",
    args: [],
  });
  return result.rows.map((row) => ({ id: String(row.id), code: String(row.code), name: String(row.name) }));
}

export async function setBranchAssignment(db: Client, actor: Staff, branchId: string, staffId: string, active: boolean) {
  const tx = await db.transaction("write");
  try {
    const { rows: allowed } = await tx.execute({
      sql: `SELECT b.organization_id
        ${membership}
        JOIN branches b ON b.organization_id=so.organization_id AND b.id=? AND b.active=1
        JOIN staff_organizations target ON target.organization_id=so.organization_id AND target.staff_id=?
        JOIN staff_users cashier ON cashier.id=target.staff_id AND cashier.active=1
          AND COALESCE(cashier.job_role,cashier.role) IN ('cashier','kitchen')
        WHERE so.staff_id=? AND COALESCE(s.job_role,s.role)='admin'`,
      args: [branchId, staffId, actor.id],
    });
    if (!allowed.length) {
      await tx.rollback();
      return false;
    }
    const organization = allowed[0].organization_id;
    const desired = Number(active);
    const result = await tx.execute({
      sql: `INSERT INTO staff_branch_assignments(staff_id,branch_id,organization_id,active,updated_by)
        SELECT ?,?,?,?,? WHERE ?=1 OR EXISTS (
          SELECT 1 FROM staff_branch_assignments WHERE staff_id=? AND branch_id=?
        )
        ON CONFLICT(staff_id,branch_id) DO UPDATE SET
          active=excluded.active, updated_by=excluded.updated_by, updated_at=CURRENT_TIMESTAMP
        WHERE staff_branch_assignments.active<>excluded.active`,
      args: [staffId, branchId, organization, desired, actor.id, desired, staffId, branchId],
    });
    if (result.rowsAffected > 0) {
      await tx.execute({
        sql: `INSERT INTO branch_assignment_events(id,staff_id,branch_id,organization_id,actor_id,active)
          VALUES (?,?,?,?,?,?)`,
        args: [randomUUID(), staffId, branchId, organization, actor.id, desired],
      });
    }

    await tx.commit();
    return true;
  } catch (error) {
    if (!tx.closed) await tx.rollback();
    throw error;
  }
}
