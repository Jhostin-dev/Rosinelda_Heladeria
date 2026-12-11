export const stampsPerReward = 10;

export type CustomerSession = {
  id: string;
  name: string;
  email: string;
  accountCode: string;
  createdAt: string;
};

export type OrderStatus = "pending" | "paid" | "void";

export type CustomerOrder = {
  id: string;
  status: OrderStatus;
  createdAt: string;
  subtotal: number;
  discount: number;
  tax: number;
  taxBps: number;
  total: number;
  invoice: string | null;
  points: number;
  itemCount: number;
  units: number;
};

export type CustomerOrderLine = {
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  configuration: string | null;
};

export type CustomerPayment = {
  method: string;
  amount: number;
  tendered: number | null;
  change: number | null;
};

export type CustomerOrderDetail = CustomerOrder & {
  issuedAt: string | null;
  voidReason: string | null;
  lines: CustomerOrderLine[];
  payment: CustomerPayment | null;
};

export type LoyaltyEntry = {
  id: string;
  kind: "earn" | "redeem" | "reverse";
  points: number;
  createdAt: string;
  orderId: string;
  invoice: string | null;
};

export type LoyaltyReward = {
  id: string;
  name: string;
  pointsRequired: number;
  productName: string;
  available: boolean;
};

export type CustomerDashboard = {
  customer: CustomerSession;
  points: number;
  stamps: number;
  freeRewards: number;
  orders: CustomerOrder[];
  entries: LoyaltyEntry[];
  rewards: LoyaltyReward[];
};

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function validEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export function passwordProblem(value: string) {
  if (value.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (value.length > 128) return "La contraseña no puede superar los 128 caracteres.";
  if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(value)) return "La contraseña debe incluir al menos una letra.";
  if (!/\d/.test(value)) return "La contraseña debe incluir al menos un número.";
  return null;
}

export function nameProblem(value: string) {
  const name = value.trim();
  if (name.length < 2) return "Escribe tu nombre para la cuenta.";
  if (name.length > 80) return "El nombre no puede superar los 80 caracteres.";
  if (/[\u0000-\u001f\u007f]/.test(name)) return "El nombre contiene caracteres no permitidos.";
  return null;
}

export function normalizeMembershipCode(value: string) {
  return value.trim().toUpperCase();
}

export function validMembershipCode(value: string) {
  return /^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/.test(normalizeMembershipCode(value));
}

export function validId(value: string) {
  return /^[\w-]{1,64}$/.test(value);
}

export function safeNextPath(value: unknown, fallback = "/mi-cuenta") {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate !== "string") return fallback;
  const path = candidate.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || path.length > 200) return fallback;
  return path;
}

export function loyaltyProgress(points: number) {
  const safe = Number.isFinite(points) && points > 0 ? Math.floor(points) : 0;
  return {
    stamps: safe % stampsPerReward,
    freeRewards: Math.floor(safe / stampsPerReward),
  };
}

export function orderStatusLabel(status: OrderStatus) {
  return status === "paid" ? "Pagada" : status === "void" ? "Anulada" : "Pendiente";
}

export function paymentMethodLabel(method: string) {
  if (method === "cash" || method === "simulated_cash") return "Efectivo simulado";
  if (method === "transfer") return "Transferencia simulada";
  return "Tarjeta simulada";
}

export function formatDate(value: string) {
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? value.replace(" ", "T") + "Z"
    : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-EC", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Guayaquil",
  }).format(date);
}

export function orderPointsLabel(points: number) {
  if (points > 0) return `+${points} ${points === 1 ? "sello" : "sellos"}`;
  if (points < 0) return `${points} sellos`;
  return "Sin sellos";
}
