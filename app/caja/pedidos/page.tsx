import type { Metadata } from "next";
import { PosOrders } from "@/components/checkout/pos-orders";
import { requireCashier } from "@/lib/pos/session";
import "./orders.css";

export const metadata: Metadata = { title: "Pedidos | La Rosinelda" };

export default async function PosOrdersPage() {
  await requireCashier("/caja/pedidos");
  return <PosOrders />;
}
