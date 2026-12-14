export type PublicOrderStatus = "pending" | "confirmed" | "preparing" | "ready" | "delivered" | "cancelled";
export type PublicFulfillment = "pickup" | "delivery";
export type PublicPaymentMethod = "card" | "cash";

export type PublicOrderSummary = {
  origin?: "web" | "pos";
  branchId?: string;
  paymentLabel?: string;
  id: string;
  code: string;
  status: PublicOrderStatus;
  branchName: string;
  fulfillment: PublicFulfillment;
  total: number;
  itemCount: number;
  units: number;
  itemsLabel: string;
  createdAt: string;
  customerName: string;
};

export type PublicOrderLine = {
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  configuration: string | null;
};

export type PublicOrderEvent = {
  id: string;
  eventType: string;
  actorType: string;
  note: string | null;
  createdAt: string;
};

export type PublicOrderDetail = PublicOrderSummary & {
  customerId: string | null;
  guestName: string | null;
  guestEmail: string | null;
  branchId: string;
  deliveryNote: string | null;
  paymentMethod: PublicPaymentMethod;
  paymentStatus: "authorized" | "pending";
  subtotal: number;
  tax: number;
  taxBps: number;
  confirmedAt: string | null;
  readyAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  lines: PublicOrderLine[];
  events: PublicOrderEvent[];
};

export function validPublicOrderKey(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9-]{36}$/.test(value);
}

export function validPublicOrderCode(value: unknown): value is string {
  return typeof value === "string" && /^PED-[A-Z0-9]{6,10}$/.test(value.trim().toUpperCase());
}

export function normalizePublicOrderCode(value: string) {
  return value.trim().toUpperCase();
}

export function validFulfillment(value: unknown): value is PublicFulfillment {
  return value === "pickup" || value === "delivery";
}

export function validPaymentMethod(value: unknown): value is PublicPaymentMethod {
  return value === "card" || value === "cash";
}

export function guestNameProblem(value: string) {
  const name = value.trim();
  if (name.length < 2) return "Escribe el nombre de quien recibe el pedido.";
  if (name.length > 80) return "El nombre no puede superar los 80 caracteres.";
  if (/[\u0000-\u001f\u007f]/.test(name)) return "El nombre contiene caracteres no permitidos.";
  return null;
}

export function guestEmailProblem(value: string) {
  if (!value.trim()) return null;
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
    ? null
    : "Escribe un correo de contacto válido.";
}

export function deliveryNoteProblem(fulfillment: PublicFulfillment, value: string) {
  if (fulfillment === "pickup") return null;
  const note = value.trim();
  if (note.length < 8) return "Escribe una dirección o referencia de entrega de al menos 8 caracteres.";
  if (note.length > 200) return "La referencia de entrega no puede superar los 200 caracteres.";
  return null;
}

export function publicStatusLabel(status: PublicOrderStatus) {
  const labels: Record<PublicOrderStatus, string> = {
    pending: "Pendiente de confirmación",
    confirmed: "Confirmado",
    preparing: "En preparación",
    ready: "Listo para retirar",
    delivered: "Entregado",
    cancelled: "Cancelado",
  };
  return labels[status];
}

export function fulfillmentLabel(value: PublicFulfillment) {
  return value === "delivery" ? "Entrega a domicilio" : "Retiro en local";
}
