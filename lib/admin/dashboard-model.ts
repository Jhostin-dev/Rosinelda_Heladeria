import { validBranchIdentifier } from "@/lib/branches/model";

export const dashboardPeriods = ["today", "yesterday", "last7", "month", "custom"] as const;
export type DashboardPeriod = (typeof dashboardPeriods)[number];
export type DateRange = { from: string; to: string };
export type DashboardFilters = DateRange & { period: DashboardPeriod; branchId?: string };
export type SalesCount = { count: number; cents: number };
export type DashboardBranch = { id: string; code: string; name: string };
export type RankedProduct = { id: string | null; name: string; units: number };
export type DashboardAlert = {
  kind: "stock_out" | "stock_low" | "pending_order" | "long_shift" | "cash_difference" | "unpriced" | "missing_image";
  branchId: string | null;
  subject: string;
  value: number;
  unit: string | null;
};

export type AdminDashboard = {
  generatedAt: string;
  timeZone: "America/Guayaquil";
  filters: DashboardFilters;
  branches: DashboardBranch[];
  sales: {
    today: SalesCount;
    month: SalesCount;
    period: SalesCount & { averageCents: number | null };
    byBranch: (DashboardBranch & SalesCount)[];
    byMethod: { cash: number; card: number; transfer: number };
    onlineCashPending: SalesCount;
  };
  orders: { total: number; pending: number; confirmed: number; preparing: number; ready: number; delivered: number; cancelled: number };
  products: { best: RankedProduct[]; lowRotation: RankedProduct[] | null };
  expensesCents: number;
  cash: { openShifts: number; closedWithDifference: number; netDifferenceCents: number };
  stock: { low: number; out: number };
  rewards: { pending: number; completed: number };
  alerts: DashboardAlert[];
  activity: { kind: string; branchId: string | null; at: string }[];
};

const dayMs = 86_400_000;
const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", dateStyle: "short" });

function day(now: Date) {
  const parts = localDate.formatToParts(now);
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value.padStart(type === "year" ? 4 : 2, "0"))
    .join("-");
}

function shift(date: string, days: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + days * dayMs).toISOString().slice(0, 10);
}

export function rangeDays({ from, to }: DateRange) {
  return (Date.parse(to) - Date.parse(from)) / dayMs + 1;
}

function validDate(value: string | null): value is string {
  return value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && shift(value, 0) === value;
}

export function dashboardWindows(now: Date) {
  const today = day(now);
  return { today, monthStart: today.slice(0, 7) + "-01" };
}

export function parseDashboardFilters(params: URLSearchParams, now = new Date()): DashboardFilters | null {
  for (const key of ["period", "from", "to", "branchId"]) if (params.getAll(key).length > 1) return null;
  const period = params.get("period") ?? "today";
  if (!dashboardPeriods.some((known) => known === period)) return null;
  const branch = params.get("branchId");
  if (branch !== null && !validBranchIdentifier(branch)) return null;
  const branchId = branch ?? undefined;
  const from = params.get("from");
  const to = params.get("to");
  if (period === "custom") {
    if (!validDate(from) || !validDate(to) || from > to || rangeDays({ from, to }) > 366) return null;
    return { period, from, to, branchId };
  }
  if (from !== null || to !== null) return null;
  const { today, monthStart } = dashboardWindows(now);
  if (period === "yesterday") {
    const yesterday = shift(today, -1);
    return { period, from: yesterday, to: yesterday, branchId };
  }
  if (period === "last7") return { period, from: shift(today, -6), to: today, branchId };
  if (period === "month") return { period, from: monthStart, to: today, branchId };
  return { period: "today", from: today, to: today, branchId };
}
