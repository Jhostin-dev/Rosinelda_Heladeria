"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function AdminForm({ children, endpoint, submit, reset = false }: {
  children: ReactNode; endpoint: "productos" | "inventario" | "categorias" | "empleados"; submit: string; reset?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [key, setKey] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const requestKey = key || crypto.randomUUID();
    data.set("key", requestKey);
    setKey(requestKey);
    setPending(true);
    setMessage("");
    setError(false);
    try {
      const response = await fetch("/api/admin/" + endpoint, { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "No se pudo guardar.");
      setKey("");
      setMessage("Cambios guardados.");
      if (reset) form.reset();
      if (endpoint === "productos" && !data.get("id")) {
        router.push("/admin/productos?id=" + encodeURIComponent(result.id));
      }
      router.refresh();
    } catch (failure) {
      setError(true);
      setMessage(failure instanceof Error ? failure.message : "No se pudo guardar.");
    } finally {
      setPending(false);
    }
  }

  return <form className="admin-form" onSubmit={save}>
    <fieldset disabled={pending}>
      {children}
      <Button type="submit">{pending ? "Guardando…" : submit}</Button>
    </fieldset>
    {message && <p role={error ? "alert" : "status"} className={error ? "pos-error" : undefined}>{message}</p>}
  </form>;
}
