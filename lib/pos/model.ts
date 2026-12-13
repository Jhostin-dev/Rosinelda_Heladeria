import { validBranchIdentifier } from "@/lib/branches/model";
import { normalizeMembershipCode, validMembershipCode } from "@/lib/customers/model";

export const paymentLabels = { cash: "Efectivo", card: "Tarjeta simulada", transfer: "Transferencia simulada" } as const;
export type Method = keyof typeof paymentLabels;
export type StaffRole = "admin" | "cashier" | "kitchen";
export type SaleProduct = { id: string; name: string; price: number; categoryId: string; categoryName: string };
export type Totals = { subtotal: number; discount: number; tax: number; total: number; taxBps: number };
export type Invoice = Totals & {
  id: string; series: string; number: number; issuedAt: string; customer: string; method: Method;
  branchId: string; branchName: string;
  change: number | null; tendered: number | null; reference: string | null; voidReason: string | null;
  lines: { name: string; quantity: number; unitPrice: number; subtotal: number }[];
};
export type SaleResult = { status: "approved"; invoiceId: string } | { status: "declined"; reason: string };
export type Dashboard = {
  count: number; total: number; voidedCount: number;
  products: { name: string; quantity: number }[];
  methods: { method: Method; total: number }[];
  lowStock: { name: string; unit: string; stock: number }[];
  invoices: { id: string; label: string; total: number; voided: boolean }[];
};
export type PosBranch = { id: string; code: string; name: string };
export type PosView = {
  role: StaffRole;
  branchId: string;
  branchName: string;
  branches: PosBranch[];
  products: SaleProduct[];
  categories: { id: string; name: string }[];
  taxBps: number;
  dashboard: Dashboard;
};

export type Payment =
  | { method: "cash"; tendered: number }
  | { method: "card"; scenario: "approve" | "decline" }
  | { method: "transfer"; reference: string };
export type CustomerChoice = "final" | "demo" | "member";
export type PosMember = {
  id: string;
  name: string;
  accountCode: string;
  points: number;
  stamps: number;
  freeRewards: number;
};
export type Checkout = {
  key: string;
  lines: { id: string; quantity: number }[];
  discount: number;
  expectedTotal: number;
  customer: CustomerChoice;
  customerCode?: string;
  branchId?: string;
  payment: Payment;
};

export function totals(subtotal: number, discount: number, taxBps: number): Totals {
  const base = subtotal - discount;
  const tax = Math.floor((base * taxBps + 5000) / 10_000);
  return { subtotal, discount, tax, total: base + tax, taxBps };
}

export function toCents(value: string) {
  const match = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : null;
}

export function invoiceNumber(series: string, number: number) {
  return series + "-" + String(number).padStart(6, "0");
}

export function validKey(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9-]{36}$/.test(value);
}

function cents(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10_000_000_000;
}

function readPayment(value: unknown): Payment | null {
  if (!value || typeof value !== "object") return null;
  if ("method" in value && value.method === "cash" && "tendered" in value && cents(value.tendered)) {
    return { method: "cash", tendered: value.tendered };
  }
  if ("method" in value && value.method === "card" && "scenario" in value && (value.scenario === "approve" || value.scenario === "decline")) {
    return { method: "card", scenario: value.scenario };
  }
  if ("method" in value && value.method === "transfer" && "reference" in value && typeof value.reference === "string") {
    const reference = value.reference.trim().toUpperCase();
    if (/^[A-Z][A-Z0-9-]{5,31}$/.test(reference)) return { method: "transfer", reference };
  }
  return null;
}

export function parseCheckout(input: Record<string, unknown>): Checkout | null {
  const payment = readPayment(input.payment);
  if (!payment || !validKey(input.key) || !cents(input.discount) || !cents(input.expectedTotal) ||
    (input.customer !== "final" && input.customer !== "demo" && input.customer !== "member") ||
    !Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 30) return null;

  let customerCode: string | undefined;
  if (input.customer === "member") {
    if (typeof input.customerCode !== "string" || !validMembershipCode(input.customerCode)) return null;
    customerCode = normalizeMembershipCode(input.customerCode);
  }
  if (input.branchId !== undefined && !validBranchIdentifier(input.branchId)) return null;

  const lines: Checkout["lines"] = [];
  for (const line of input.lines) {
    if (!line || typeof line.id !== "string" || !/^[\w-]{1,64}$/.test(line.id) ||
      !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) return null;
    lines.push({ id: line.id, quantity: line.quantity });
  }
  if (new Set(lines.map((line) => line.id)).size !== lines.length) return null;

  return {
    key: input.key, lines: lines.sort((a, b) => a.id.localeCompare(b.id)), discount: input.discount,
    expectedTotal: input.expectedTotal, payment, customer: input.customer,
    ...(customerCode && { customerCode }),
    ...(typeof input.branchId === "string" && { branchId: input.branchId }),
  };
}
