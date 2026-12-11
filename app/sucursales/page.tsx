import type { Metadata } from "next";
import { BranchWorkspace } from "@/components/branches/workspace";
import "./branches.css";

export const metadata: Metadata = { title: "Sucursales | La Rosinelda" };

export default function BranchesPage() {
  return <main id="contenido" tabIndex={-1} className="shell section branches-page">
    <BranchWorkspace />
  </main>;
}
