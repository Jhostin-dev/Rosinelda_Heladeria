export const legacyBranchId = "demo-local-1";

export type Branch = { id: string; code: string; name: string; active: boolean };
export type BranchAccess = {
  organization: string;
  organizationId: string;
  staff: string;
  role: "admin" | "cashier" | "kitchen";
  branches: Branch[];
};
export type BranchDetail = {
  branch: Branch;
  cashiers: { id: string; name: string; role: "cashier" | "kitchen"; assigned: boolean }[];
};

export function validBranchIdentifier(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
}
