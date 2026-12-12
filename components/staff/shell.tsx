import type { ReactNode } from "react";
import { currentStaff } from "@/lib/pos/session";
import { StaffNavigation } from "./navigation";
import "./staff.css";

export default async function StaffShell({ children }: { children: ReactNode }) {
  const staff = await currentStaff();
  return <>{staff && <StaffNavigation admin={staff.role === "admin"} />}{children}</>;
}
