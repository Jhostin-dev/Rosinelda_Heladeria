"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { validIdentity } from "@/lib/customers/identity-format";
import { Button } from "@/components/ui/button";

export function IdentityForm() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return <form className="customer-form" onSubmit={async (event) => {
    event.preventDefault();
    if (busy) return;
    const identity = String(new FormData(event.currentTarget).get("identity") ?? "");
    if (!validIdentity(identity, true)) { setStatus("Escribe una cédula válida."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/cuenta", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "identity", identity }) });
      if (!response.ok) { setStatus("No se pudo asociar la cédula."); return; }
      router.refresh();
    } catch { setStatus("No se pudo guardar. Intenta de nuevo."); }
    finally { setBusy(false); }
  }}>
    <label>Cédula ecuatoriana<input name="identity" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required />
      <small>Permite localizar tu membresía al comprar en caja.</small></label>
    <Button type="submit" disabled={busy}>Asociar cédula</Button>
    <p role="status">{status}</p>
  </form>;
}
