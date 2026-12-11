export type RedemptionStatus = "pending" | "confirmed" | "cancelled";

export type RedemptionBranch = {
  id: string;
  code: string;
  name: string;
};

export type RedemptionReward = {
  id: string;
  name: string;
  pointsRequired: number;
  productName: string;
  available: boolean;
};

export type RedemptionRequest = {
  id: string;
  code: string;
  rewardId: string;
  rewardName: string;
  rewardCost: number;
  branchId: string;
  branchName: string;
  status: RedemptionStatus;
  createdAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  redemptionId: string | null;
};

export type CashierRedemption = {
  requestId: string;
  code: string;
  status: RedemptionStatus;
  customerName: string;
  accountCode: string;
  rewardName: string;
  rewardCost: number;
  productName: string;
  branchId: string;
  branchName: string;
  points: number;
  createdAt: string;
  confirmedAt: string | null;
  redemptionId: string | null;
  canConfirm: boolean;
};

export function validRedemptionKey(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9-]{36}$/.test(value);
}

export function validRedemptionCode(value: unknown): value is string {
  return typeof value === "string" && /^REC-[A-Z0-9]{6,10}$/.test(value.trim().toUpperCase());
}

export function normalizeRedemptionCode(value: string) {
  return value.trim().toUpperCase();
}

export function redemptionStatusLabel(status: RedemptionStatus) {
  if (status === "confirmed") return "Canjeada";
  if (status === "cancelled") return "Cancelada";
  return "Pendiente";
}
