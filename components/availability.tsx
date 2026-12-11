"use client";

import { useId, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "./ui/button";

type AvailabilityProps = {
  label: string;
  description: string;
  variant?: "primary" | "outline" | "icon";
  className?: string;
  children?: React.ReactNode;
};

export function Availability({ label, description, variant, className, children }: AvailabilityProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  return <>
    <Button type="button" variant={variant} className={className} aria-label={label} onClick={() => dialog.current?.showModal()}>
      {children ?? label}
    </Button>
    <dialog ref={dialog} aria-labelledby={id} className="availability">
      <form method="dialog">
        <Button variant="icon" aria-label="Cerrar"><X size={19} aria-hidden /></Button>
      </form>
      <h2 id={id}>{label}</h2>
      <p>{description}</p>
    </dialog>
  </>;
}
