import type { Metadata } from "next";
import { PosOrders } from "@/components/checkout/pos-orders";
import { requireStaffPage } from "@/lib/pos/session";
import "./orders.css";

export const metadata: Metadata = { title: "Pedidos | La Rosinelda" };

export default async function PosOrdersPage() {
  await requireStaffPage("/caja/pedidos");
  return <PosOrders />;
}
