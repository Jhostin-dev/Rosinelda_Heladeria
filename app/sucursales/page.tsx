import type { Metadata } from "next";
import { BranchWorkspace } from "@/components/branches/workspace";
import { requireCashier } from "@/lib/pos/session";
import "./branches.css";

export const metadata: Metadata = { title: "Sucursales | La Rosinelda" };

export default async function BranchesPage() {
  await requireCashier("/sucursales");
  return <main id="contenido" tabIndex={-1} className="shell section branches-page">
    <BranchWorkspace />
  </main>;
}
