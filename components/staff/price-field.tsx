"use client";

import { useState } from "react";

export function PriceField({ defaultValue }: { defaultValue: number }) {
  const [value, setValue] = useState(defaultValue > 0 ? (defaultValue / 100).toFixed(2) : "");
  const parsed = Number(value.replace(",", "."));
  const cents = Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
  const valid = Number.isInteger(cents) && cents >= 0 && cents <= 1_000_000;
  return <div className="price-field">
    <label>Precio en USD
      <input inputMode="decimal" value={value} placeholder="0.00" required
        onChange={(event) => setValue(event.target.value)} aria-describedby="price-help" />
    </label>
    <input type="hidden" name="price" value={valid ? cents : 0} />
    <small id="price-help" className={valid ? "" : "pos-error"}>
      {valid ? "Se guardará como " + cents + " centavos." : "Escribe un precio entre 0 y 10,000 USD."}
    </small>
  </div>;
}
