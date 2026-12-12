import assert from "node:assert/strict";
import { test } from "node:test";
import { dashboardWindows, parseDashboardFilters } from "../lib/admin/dashboard-model";

const filters = (query: string, now = new Date("2026-12-12T04:59:59Z")) => parseDashboardFilters(new URLSearchParams(query), now);

test("los períodos relativos cambian al cruzar medianoche de Guayaquil", () => {
  assert.deepEqual(dashboardWindows(new Date("2026-12-12T04:59:59Z")), { today: "2026-12-11", monthStart: "2026-12-01" });
  assert.deepEqual(dashboardWindows(new Date("2026-12-12T05:00:00Z")), { today: "2026-12-12", monthStart: "2026-12-01" });
  assert.deepEqual(filters("period=last7&branchId=demo-local-1"),
    { period: "last7", from: "2026-12-05", to: "2026-12-11", branchId: "demo-local-1" });
  assert.equal(filters("period=yesterday")?.to, "2026-12-10");
  assert.equal(filters("period=month")?.from, "2026-12-01");
});

test("el filtro rechaza fechas imposibles, rangos inválidos, parámetros repetidos y sucursales malformadas", () => {
  for (const input of [
    "period=custom&from=2026-02-30&to=2026-03-01",
    "period=custom&from=2026-03-03&to=2026-03-01",
    "period=custom&from=2024-01-01&to=2026-01-01",
    "period=today&from=2026-01-01",
    "period=today&period=yesterday",
    "period=today&branchId=invalid%2Fbranch",
  ]) assert.equal(filters(input), null, input);
  assert.equal(filters("period=custom&from=2024-02-29&to=2024-03-01")?.from, "2024-02-29");
});
