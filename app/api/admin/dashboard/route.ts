import type { NextRequest } from "next/server";
import { adminFailure, adminFrom, adminJson, AdminError } from "@/lib/admin/context";
import { readAdminDashboard } from "@/lib/admin/dashboard";
import { parseDashboardFilters } from "@/lib/admin/dashboard-model";

export async function GET(request: NextRequest) {
  try {
    const { db, staff } = await adminFrom(request);
    const now = new Date();
    const filters = parseDashboardFilters(request.nextUrl.searchParams, now);
    if (!filters) throw new AdminError("Selecciona un período válido y una sucursal autorizada.");
    return adminJson(await readAdminDashboard(db, staff, filters, now));
  } catch (error) {
    return adminFailure(error);
  }
}
