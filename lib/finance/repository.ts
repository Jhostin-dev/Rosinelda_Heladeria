import "server-only";
import type { Client, InArgs, Row } from "@libsql/client/web";
import { listBranches } from "@/lib/branches/repository";
import { listShifts, type ShiftView } from "@/lib/cash/shifts";
import type { Staff } from "@/lib/pos/auth";
import { listExpenses, type ExpenseView } from "./expenses";
import { onlineAccountingDate, recognizedOnline } from "./recognition";

export class FinanceError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

type BranchRow = { id: string; code: string; name: string };
type PosAggregate = { paid: number; voided: number; paidTax: number; paidDiscount: number; voidTax: number; voidDiscount: number; paidCount: number; voidCount: number };
type PaymentAggregate = { cash: number; card: number; transfer: number };
type BranchBase = BranchRow & PosAggregate & {
  onlineTotal: number;
  onlineTax: number;
  onlineDiscount: number;
  onlineCount: number;
  expenses: number;
};
export type BranchFinance = BranchBase & { gross: number; net: number; operatingResult: number };
export type DailyFinance = BranchBase & { period: string; gross: number; net: number; operatingResult: number };
export type FinanceTotals = {
  paidCount: number; voidCount: number; onlineCount: number;
  gross: number; net: number; tax: number; discounts: number; voided: number; expenses: number; operatingResult: number;
  payments: PaymentAggregate;
};
export type FinanceReport = {
  from: string;
  to: string;
  branchId: string | null;
  branches: BranchRow[];
  totals: FinanceTotals;
  branchComparison: BranchFinance[];
  daily: DailyFinance[];
  monthly: DailyFinance[];
  expenses: ExpenseView[];
  shifts: ShiftView[];
};

function emptyPos(): PosAggregate {
  return { paid: 0, voided: 0, paidTax: 0, paidDiscount: 0, voidTax: 0, voidDiscount: 0, paidCount: 0, voidCount: 0 };
}
function emptyPayments(): PaymentAggregate {
  return { cash: 0, card: 0, transfer: 0 };
}

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
}

function scope(column: string, ids: string[]) {
  return `${column} IN (${ids.map(() => "?").join(",")})`;
}

function addPos(target: PosAggregate, row: Row) {
  const status = String(row.status);
  if (status === "paid") {
    target.paid += Number(row.total);
    target.paidTax += Number(row.tax);
    target.paidDiscount += Number(row.discount);
    target.paidCount += Number(row.count);
  } else if (status === "void") {
    target.voided += Number(row.total);
    target.voidTax += Number(row.tax);
    target.voidDiscount += Number(row.discount);
    target.voidCount += Number(row.count);
  }
}

function addPayment(target: PaymentAggregate, method: unknown, amount: unknown) {
  const value = String(method);
  const cents = Number(amount);
  if (value === "cash") target.cash += cents;
  else if (value === "transfer") target.transfer += cents;
  else target.card += cents;
}

function finish<T extends BranchBase>(row: T) {
  const net = row.paid + row.onlineTotal;
  const gross = row.paid + row.voided + row.onlineTotal;
  return {
    ...row,
    net,
    gross,
    operatingResult: net - (row.paidTax + row.onlineTax) - row.expenses,
  };
}

function baseBranch(branch: BranchRow): BranchBase {
  return {
    ...branch,
    ...emptyPos(),
    onlineTotal: 0,
    onlineTax: 0,
    onlineDiscount: 0,
    onlineCount: 0,
    expenses: 0,
  };
}

export async function getFinanceReport(db: Client, staff: Staff, input: { from: string; to: string; branchId?: string }): Promise<FinanceReport> {
  if (staff.role !== "admin") throw new FinanceError("Solo administración puede consultar el dashboard financiero.", 403);
  if (!validDate(input.from) || !validDate(input.to) || input.from > input.to) {
    throw new FinanceError("El rango de fechas no es válido.", 400);
  }
  const access = await listBranches(db, staff);
  if (!access) throw new FinanceError("Tu cuenta no pertenece a una organización activa.", 403);
  const allBranches = access.branches.filter((branch) => branch.active)
    .map((branch) => ({ id: branch.id, code: branch.code, name: branch.name }));
  if (input.branchId && !allBranches.some((branch) => branch.id === input.branchId)) {
    throw new FinanceError("No tienes acceso a esta sucursal.", 403);
  }
  const branches = input.branchId ? allBranches.filter((branch) => branch.id === input.branchId) : allBranches;
  if (!branches.length) {
    return {
      from: input.from, to: input.to, branchId: input.branchId ?? null, branches,
      totals: {
        paidCount: 0, voidCount: 0, onlineCount: 0,
        gross: 0, net: 0, tax: 0, discounts: 0, voided: 0, expenses: 0, operatingResult: 0,
        payments: emptyPayments(),
      },
      branchComparison: [], daily: [], monthly: [], expenses: [], shifts: [],
    };
  }

  const ids = branches.map((branch) => branch.id);
  const args: InArgs = [input.from, input.to, ...ids];
  const posScope = scope("o.branch_id", ids);
  const onlineScope = scope("p.branch_id", ids);
  const [posRows, onlineRows, expenseRows, posPayments, onlinePayments, dailyPos, dailyOnline, dailyExpenses, monthlyPos, monthlyOnline, monthlyExpenses] = await db.batch([
    {
      sql: `SELECT o.branch_id,o.status,COUNT(*) AS count,SUM(o.total_cents) AS total,
        SUM(o.tax_cents) AS tax,SUM(o.discount_cents) AS discount
        FROM orders o WHERE o.status IN ('paid','void') AND date(o.created_at,'-5 hours') BETWEEN ? AND ?
          AND ${posScope} GROUP BY o.branch_id,o.status`,
      args,
    },
    {
      sql: `SELECT p.branch_id,COUNT(*) AS count,SUM(p.total_cents) AS total,
        SUM(p.tax_cents) AS tax,SUM(p.discount_cents) AS discount
        FROM public_orders p WHERE ${recognizedOnline}
          AND date(${onlineAccountingDate},'-5 hours') BETWEEN ? AND ? AND ${onlineScope}
        GROUP BY p.branch_id`,
      args,
    },
    {
      sql: `SELECT e.branch_id,SUM(e.amount_cents) AS total FROM expenses e
        WHERE e.status='active' AND e.expense_date BETWEEN ? AND ? AND ${scope("e.branch_id", ids)}
        GROUP BY e.branch_id`,
      args,
    },
    {
      sql: `SELECT COALESCE(pd.method, CASE p.method WHEN 'simulated_cash' THEN 'cash' ELSE 'card' END) AS method,
        SUM(p.amount_cents) AS total FROM payments p JOIN orders o ON o.id=p.order_id
        LEFT JOIN pos_payment_details pd ON pd.attempt_id=p.attempt_id
        WHERE o.status='paid' AND date(o.created_at,'-5 hours') BETWEEN ? AND ? AND ${posScope}
        GROUP BY 1`,
      args,
    },
    {
      sql: `SELECT pp.method,SUM(pp.amount_cents) AS total FROM public_order_payments pp
        JOIN public_orders p ON p.id=pp.order_id
        WHERE pp.status='authorized' AND pp.method='card' AND ${recognizedOnline}
          AND date(${onlineAccountingDate},'-5 hours') BETWEEN ? AND ? AND ${onlineScope}
        GROUP BY pp.method`,
      args,
    },
    {
      sql: `SELECT date(o.created_at,'-5 hours') AS period,o.branch_id,o.status,COUNT(*) AS count,
        SUM(o.total_cents) AS total,SUM(o.tax_cents) AS tax,SUM(o.discount_cents) AS discount
        FROM orders o WHERE o.status IN ('paid','void') AND date(o.created_at,'-5 hours') BETWEEN ? AND ?
          AND ${posScope} GROUP BY period,o.branch_id,o.status`,
      args,
    },
    {
      sql: `SELECT date(${onlineAccountingDate},'-5 hours') AS period,p.branch_id,COUNT(*) AS count,
        SUM(p.total_cents) AS total,SUM(p.tax_cents) AS tax,SUM(p.discount_cents) AS discount
        FROM public_orders p WHERE ${recognizedOnline}
          AND date(${onlineAccountingDate},'-5 hours') BETWEEN ? AND ? AND ${onlineScope}
        GROUP BY period,p.branch_id`,
      args,
    },
    {
      sql: `SELECT e.expense_date AS period,e.branch_id,SUM(e.amount_cents) AS total FROM expenses e
        WHERE e.status='active' AND e.expense_date BETWEEN ? AND ? AND ${scope("e.branch_id", ids)}
        GROUP BY period,e.branch_id`,
      args: [input.from, input.to, ...ids],
    },
    {
      sql: `SELECT strftime('%Y-%m',o.created_at,'-5 hours') AS period,o.branch_id,o.status,COUNT(*) AS count,
        SUM(o.total_cents) AS total,SUM(o.tax_cents) AS tax,SUM(o.discount_cents) AS discount
        FROM orders o WHERE o.status IN ('paid','void') AND date(o.created_at,'-5 hours') BETWEEN ? AND ?
          AND ${posScope} GROUP BY period,o.branch_id,o.status`,
      args,
    },
    {
      sql: `SELECT strftime('%Y-%m',${onlineAccountingDate},'-5 hours') AS period,p.branch_id,COUNT(*) AS count,
        SUM(p.total_cents) AS total,SUM(p.tax_cents) AS tax,SUM(p.discount_cents) AS discount
        FROM public_orders p WHERE ${recognizedOnline}
          AND date(${onlineAccountingDate},'-5 hours') BETWEEN ? AND ? AND ${onlineScope}
        GROUP BY period,p.branch_id`,
      args,
    },
    {
      sql: `SELECT strftime('%Y-%m',e.expense_date) AS period,e.branch_id,SUM(e.amount_cents) AS total FROM expenses e
        WHERE e.status='active' AND e.expense_date BETWEEN ? AND ? AND ${scope("e.branch_id", ids)}
        GROUP BY period,e.branch_id`,
      args: [input.from, input.to, ...ids],
    },
  ], "read");

  const branchMap = new Map(branches.map((branch) => [branch.id, baseBranch(branch)]));
  for (const row of posRows.rows) {
    const branch = branchMap.get(String(row.branch_id));
    if (branch) addPos(branch, row);
  }
  for (const row of onlineRows.rows) {
    const branch = branchMap.get(String(row.branch_id));
    if (!branch) continue;
    branch.onlineTotal += Number(row.total);
    branch.onlineTax += Number(row.tax);
    branch.onlineDiscount += Number(row.discount);
    branch.onlineCount += Number(row.count);
  }
  for (const row of expenseRows.rows) {
    const branch = branchMap.get(String(row.branch_id));
    if (branch) branch.expenses += Number(row.total);
  }

  const branchComparison = [...branchMap.values()].map((branch) => finish(branch)).sort((a, b) => a.code.localeCompare(b.code));
  const payments = emptyPayments();
  for (const row of [...posPayments.rows, ...onlinePayments.rows]) addPayment(payments, row.method, row.total);

  const dailyMap = new Map<string, DailyFinance>();
  const applyDaily = (rows: Row[], kind: "pos" | "online" | "expense") => {
    for (const row of rows) {
      const branch = branches.find((item) => item.id === String(row.branch_id));
      if (!branch) continue;
      const period = String(row.period);
      const key = period + "|" + branch.id;
      let entry = dailyMap.get(key);
      if (!entry) {
        entry = {
          ...baseBranch(branch), period,
          gross: 0, net: 0, operatingResult: 0,
        } as DailyFinance;
        dailyMap.set(key, entry);
      }
      if (kind === "pos") addPos(entry, row);
      else if (kind === "online") {
        entry.onlineTotal += Number(row.total);
        entry.onlineTax += Number(row.tax);
        entry.onlineDiscount += Number(row.discount);
        entry.onlineCount += Number(row.count);
      } else entry.expenses += Number(row.total);
    }
  };
  applyDaily(dailyPos.rows, "pos");
  applyDaily(dailyOnline.rows, "online");
  applyDaily(dailyExpenses.rows, "expense");

  const monthlyMap = new Map<string, DailyFinance>();
  const applyMonthly = (rows: Row[], kind: "pos" | "online" | "expense") => {
    for (const row of rows) {
      const branch = branches.find((item) => item.id === String(row.branch_id));
      if (!branch) continue;
      const period = String(row.period);
      const key = period + "|" + branch.id;
      let entry = monthlyMap.get(key);
      if (!entry) {
        entry = { ...baseBranch(branch), period, gross: 0, net: 0, operatingResult: 0 } as DailyFinance;
        monthlyMap.set(key, entry);
      }
      if (kind === "pos") addPos(entry, row);
      else if (kind === "online") {
        entry.onlineTotal += Number(row.total);
        entry.onlineTax += Number(row.tax);
        entry.onlineDiscount += Number(row.discount);
        entry.onlineCount += Number(row.count);
      } else entry.expenses += Number(row.total);
    }
  };
  applyMonthly(monthlyPos.rows, "pos");
  applyMonthly(monthlyOnline.rows, "online");
  applyMonthly(monthlyExpenses.rows, "expense");

  const comparePeriod = (a: DailyFinance, b: DailyFinance) => a.period.localeCompare(b.period) || a.code.localeCompare(b.code);
  const daily = [...dailyMap.values()].map((entry) => ({ ...entry, ...finish(entry) })).sort(comparePeriod);
  const monthly = [...monthlyMap.values()].map((entry) => ({ ...entry, ...finish(entry) })).sort(comparePeriod);

  const totals = branchComparison.reduce<FinanceTotals>((sum, branch) => {
    sum.paidCount += branch.paidCount;
    sum.voidCount += branch.voidCount;
    sum.onlineCount += branch.onlineCount;
    sum.gross += branch.gross;
    sum.net += branch.net;
    sum.tax += branch.paidTax + branch.onlineTax;
    sum.discounts += branch.paidDiscount + branch.onlineDiscount;
    sum.voided += branch.voided;
    sum.expenses += branch.expenses;
    sum.operatingResult += branch.operatingResult;
    return sum;
  }, {
    paidCount: 0, voidCount: 0, onlineCount: 0,
    gross: 0, net: 0, tax: 0, discounts: 0, voided: 0, expenses: 0, operatingResult: 0,
    payments: emptyPayments(),
  });
  totals.payments = payments;

  const [expenses, shifts] = await Promise.all([
    listExpenses(db, staff, { from: input.from, to: input.to, branchId: input.branchId }),
    listShifts(db, staff, input.branchId, { from: input.from, to: input.to }),
  ]);

  return {
    from: input.from,
    to: input.to,
    branchId: input.branchId ?? null,
    branches,
    totals,
    branchComparison,
    daily,
    monthly,
    expenses,
    shifts: shifts.shifts,
  };
}
