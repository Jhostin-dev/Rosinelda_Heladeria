export const accessRoles = ["client", "cashier", "admin"] as const;
export type AccessRole = (typeof accessRoles)[number];

export function parseAccessRole(value: unknown): AccessRole | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  return typeof candidate === "string" && (accessRoles as readonly string[]).includes(candidate)
    ? candidate as AccessRole
    : null;
}

export function destinationForRole(role: "client" | "cashier" | "admin" | "kitchen") {
  if (role === "admin") return "/admin";
  if (role === "cashier") return "/caja";
  if (role === "kitchen") return "/caja/cocina";
  return "/mi-cuenta";
}
