import assert from "node:assert/strict";
import { test } from "node:test";
import { comparisonWindow, dashboardWindows, parseDashboardFilters } from "../lib/admin/dashboard-model";

const filters = (query: string, now = new Date("2026-12-12T04:59:59Z")) => parseDashboardFilters(new URLSearchParams(query), now);

test("los períodos relativos cambian al cruzar medianoche de Guayaquil", () => {
  assert.deepEqual(dashboardWindows(new Date("2026-12-12T04:59:59Z")), { today: "2026-12-11", monthStart: "2026-12-01" });
  assert.deepEqual(dashboardWindows(new Date("2026-12-12T05:00:00Z")), { today: "2026-12-12", monthStart: "2026-12-01" });
  assert.deepEqual(filters("period=last7&branchId=demo-local-1"),
    { period: "last7", from: "2026-12-05", to: "2026-12-11", branchId: "demo-local-1" });
  assert.equal(filters("period=yesterday")?.to, "2026-12-10");
  assert.equal(filters("period=month")?.from, "2026-12-01");
});

test("la semana empieza el lunes en Guayaquil", () => {
  assert.deepEqual(filters("period=week"), { period: "week", from: "2026-12-07", to: "2026-12-11", branchId: undefined });
  assert.deepEqual(filters("period=week", new Date("2026-12-14T05:00:00Z")),
    { period: "week", from: "2026-12-14", to: "2026-12-14", branchId: undefined });
});

test("el período anterior es comparable y respeta el calendario mensual", () => {
  const period = (query: string) => comparisonWindow(filters(query)!);
  assert.deepEqual(period("period=today"), { from: "2026-12-10", to: "2026-12-10" });
  assert.deepEqual(period("period=last7"), { from: "2026-11-28", to: "2026-12-04" });
  assert.deepEqual(period("period=week"), { from: "2026-11-30", to: "2026-12-04" });
  assert.deepEqual(period("period=month"), { from: "2026-11-01", to: "2026-11-11" });
  assert.deepEqual(period("period=custom&from=2026-12-01&to=2026-12-11"), { from: "2026-11-20", to: "2026-11-30" });
  assert.deepEqual(comparisonWindow({ period: "month", from: "2026-03-01", to: "2026-03-31" }),
    { from: "2026-02-01", to: "2026-02-28" });
});

test("el filtro rechaza fechas imposibles, rangos inválidos, parámetros repetidos y sucursales malformadas", () => {
  for (const input of [
    "period=custom&from=2026-02-30&to=2026-03-01",
    "period=custom&from=2026-03-03&to=2026-03-01",
    "period=custom&from=2024-01-01&to=2026-01-01",
    "period=today&from=2026-01-01",
    "period=today&period=yesterday",
    "period=today&branchId=invalid%2Fbranch",
    "period=semester",
  ]) assert.equal(filters(input), null, input);
  assert.equal(filters("period=custom&from=2024-02-29&to=2024-03-01")?.from, "2024-02-29");
});
