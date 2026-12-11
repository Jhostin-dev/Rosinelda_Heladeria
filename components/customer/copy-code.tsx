"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopyCodeButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return <Button type="button" variant="outline" onClick={async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }}>
    {copied ? <><Check size={16} aria-hidden /> Código copiado</> : <><Copy size={16} aria-hidden /> Copiar código</>}
  </Button>;
}
