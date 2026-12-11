import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { validBranchIdentifier } from "@/lib/branches/model";
import { getDatabase } from "@/lib/db/client";
import { ExpenseError } from "@/lib/finance/expenses";
import { currentPeriod } from "@/lib/finance/period";
import { FinanceError, getFinanceReport, type FinanceReport } from "@/lib/finance/repository";
import { authenticate, posCookie } from "@/lib/pos/auth";
import { formatPrice } from "@/lib/money";

function failed(error: unknown) {
  if (error instanceof FinanceError || error instanceof ExpenseError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return NextResponse.json({ error: "No se pudo generar el reporte." }, { status: 503 });
}

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

function csv(report: FinanceReport) {
  const rows: (string | number)[][] = [
    ["Reporte administrativo de demostración — No es una declaración oficial al SRI"],
    ["Desde", report.from, "Hasta", report.to, "Sucursal", report.branchId ?? "Todas"],
    [],
    ["Resumen", "Valor"],
    ["Ventas brutas", report.totals.gross / 100],
    ["Ventas netas", report.totals.net / 100],
    ["IVA", report.totals.tax / 100],
    ["Descuentos", report.totals.discounts / 100],
    ["Anulaciones", report.totals.voided / 100],
    ["Gastos", report.totals.expenses / 100],
    ["Resultado operativo estimado", report.totals.operatingResult / 100],
    ["Ventas pagadas", report.totals.paidCount],
    ["Ventas anuladas", report.totals.voidCount],
    ["Pedidos en línea válidos", report.totals.onlineCount],
    ["Efectivo", report.totals.payments.cash / 100],
    ["Tarjeta simulada", report.totals.payments.card / 100],
    ["Transferencia simulada", report.totals.payments.transfer / 100],
    [],
    ["Sucursal", "Código", "Pagadas", "Anuladas", "Online", "Brutas", "Netas", "IVA", "Descuentos", "Anulaciones", "Gastos", "Resultado"],
    ...report.branchComparison.map((branch) => [
      branch.name, branch.code, branch.paidCount, branch.voidCount, branch.onlineCount,
      branch.gross / 100, branch.net / 100, (branch.paidTax + branch.onlineTax) / 100,
      (branch.paidDiscount + branch.onlineDiscount) / 100, branch.voided / 100, branch.expenses / 100,
      branch.operatingResult / 100,
    ]),
    [],
    ["Día", "Sucursal", "Pagadas", "Anuladas", "Online", "Netas", "IVA", "Gastos", "Resultado"],
    ...report.daily.map((day) => [
      day.period, day.name, day.paidCount, day.voidCount, day.onlineCount,
      day.net / 100, (day.paidTax + day.onlineTax) / 100, day.expenses / 100, day.operatingResult / 100,
    ]),
    [],
    ["Gastos", "Sucursal", "Categoría", "Descripción", "Importe", "Estado", "Fecha"],
    ...report.expenses.map((expense) => [
      expense.id, expense.branchName, expense.category, expense.description,
      expense.amount / 100, expense.status, expense.date,
    ]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

async function pdf(report: FinanceReport) {
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 42;
  let page = document.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function line(text: string, size = 9, strong = false, color = rgb(0.38, 0.2, 0.05)) {
    if (y < margin + 20) {
      page = document.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
    page.drawText(text.slice(0, 120), { x: margin, y, size, font: strong ? bold : regular, color });
    y -= size + 5;
  }

  line("La Rosinelda · Reporte financiero administrativo", 16, true);
  line("Demostración — No es una declaración oficial al SRI", 9, false, rgb(0.73, 0.12, 0.2));
  line(`Periodo: ${report.from} a ${report.to} · Sucursal: ${report.branchId ?? "Todas"}`, 9);
  y -= 6;
  line("Resumen", 12, true);
  line(`Ventas brutas: ${formatPrice(report.totals.gross)} · Netas: ${formatPrice(report.totals.net)}`);
  line(`IVA: ${formatPrice(report.totals.tax)} · Descuentos: ${formatPrice(report.totals.discounts)} · Anulaciones: ${formatPrice(report.totals.voided)}`);
  line(`Gastos: ${formatPrice(report.totals.expenses)} · Resultado operativo estimado: ${formatPrice(report.totals.operatingResult)}`);
  line(`Efectivo: ${formatPrice(report.totals.payments.cash)} · Tarjeta: ${formatPrice(report.totals.payments.card)} · Transferencia: ${formatPrice(report.totals.payments.transfer)}`);
  y -= 8;
  line("Comparación por sucursal", 12, true);
  for (const branch of report.branchComparison) {
    line(`${branch.name} (${branch.code}) · Netas ${formatPrice(branch.net)} · IVA ${formatPrice(branch.paidTax + branch.onlineTax)} · Gastos ${formatPrice(branch.expenses)} · Resultado ${formatPrice(branch.operatingResult)}`);
  }
  y -= 8;
  line("Ventas diarias", 12, true);
  for (const day of report.daily.slice(-31)) {
    line(`${day.period} · ${day.name} · Netas ${formatPrice(day.net)} · IVA ${formatPrice(day.paidTax + day.onlineTax)} · Gastos ${formatPrice(day.expenses)}`);
  }
  y -= 8;
  line("Gastos registrados", 12, true);
  for (const expense of report.expenses.slice(0, 30)) {
    line(`${expense.date} · ${expense.branchName} · ${expense.category} · ${formatPrice(expense.amount)} · ${expense.status}`);
  }
  y -= 8;
  line("Reporte generado desde Turso Cloud. Los importes están en USD y los datos son ficticios de demostración.", 8, false, rgb(0.45, 0.45, 0.45));
  return document.save();
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    if (!db) return NextResponse.json({ error: "Configura Turso Cloud para exportar reportes." }, { status: 503 });
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return NextResponse.json({ error: "Inicia sesión como administración." }, { status: 401 });
    if (staff.role !== "admin") return NextResponse.json({ error: "Solo administración puede exportar reportes." }, { status: 403 });

    const defaults = currentPeriod();
    const from = request.nextUrl.searchParams.get("from") ?? defaults.from;
    const to = request.nextUrl.searchParams.get("to") ?? defaults.to;
    const branchId = request.nextUrl.searchParams.get("branchId") ?? undefined;
    if (branchId && !validBranchIdentifier(branchId)) {
      return NextResponse.json({ error: "Sucursal inválida." }, { status: 400 });
    }
    const format = request.nextUrl.searchParams.get("format") ?? "csv";
    if (format !== "csv" && format !== "pdf") {
      return NextResponse.json({ error: "Formato de exportación inválido." }, { status: 400 });
    }
    const report = await getFinanceReport(db, staff, { from, to, branchId });
    const filename = `rosinelda-finanzas-${from}-${to}.${format}`;
    if (format === "csv") {
      return new NextResponse(csv(report), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    const bytes = await pdf(report);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return failed(error);
  }
}
