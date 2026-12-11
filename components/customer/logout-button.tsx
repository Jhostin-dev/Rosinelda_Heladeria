"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notifyCustomerChange } from "./client";

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return <Button type="button" variant="outline" disabled={busy} onClick={async () => {
    setBusy(true);
    try {
      await fetch("/api/cuenta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      notifyCustomerChange(null);
      router.push("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }}>
    <LogOut size={16} aria-hidden /> {busy ? "Cerrando…" : "Cerrar sesión"}
  </Button>;
}
