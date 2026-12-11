import type { Metadata } from "next";
import { PosOrders } from "@/components/checkout/pos-orders";
import "./orders.css";

export const metadata: Metadata = { title: "Pedidos en línea | La Rosinelda" };

export default function PosOrdersPage() {
  return <PosOrders />;
}
