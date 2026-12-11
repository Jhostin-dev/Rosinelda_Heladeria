"use client";

import { useState } from "react";
import { IceCreamCone } from "lucide-react";
import { maxQuantity, maxToppings, optionTotal, selectedOptions, type BuilderOption, type OptionKind, type Selection } from "@/lib/builder/model";
import { formatPrice } from "@/lib/money";
import { AddToCart } from "./add-to-cart";

function ChoiceGroup({ kind, title, options, value, onChange }: {
  kind: OptionKind;
  title: string;
  options: readonly BuilderOption[];
  value: readonly string[];
  onChange: (id: string) => void;
}) {
  const multiple = kind === "topping";
  return <fieldset className="builder-group">
    <legend>{title}</legend>
    <div className="builder-options">
      {options.map((option) => <label className="builder-option" key={option.id}>
        <input
          type={multiple ? "checkbox" : "radio"}
          name={kind}
          value={option.id}
          checked={value.includes(option.id)}
          disabled={multiple && value.length >= maxToppings && !value.includes(option.id)}
          onChange={() => onChange(option.id)}
        />
        <span>{option.name}</span>
        <span className="option-price">+{formatPrice(option.priceInCents)}</span>
      </label>)}
    </div>
  </fieldset>;
}

export function Builder({ options }: { options: readonly BuilderOption[] }) {
  const [selection, setSelection] = useState<Selection>({ presentation: "", flavor: "", toppings: [] });
  const [quantity, setQuantity] = useState("1");
  const presentations = options.filter((option) => option.kind === "presentation");
  const flavors = options.filter((option) => option.kind === "flavor");
  const toppings = options.filter((option) => option.kind === "topping");
  const selected = selectedOptions(options, selection);
  const count = Number(quantity);
  const validQuantity = Number.isInteger(count) && count >= 1 && count <= maxQuantity;
  const total = selected && validQuantity ? optionTotal(selected) * count : null;

  return <div className="builder-layout">
    <div className="builder-controls">
      {options.some((option) => option.demo) && <p className="demo-label">Hay opciones y precios de demostración.</p>}
      <ChoiceGroup kind="presentation" title="Presentación" options={presentations} value={[selection.presentation]}
        onChange={(id) => setSelection({ ...selection, presentation: id })} />
      <ChoiceGroup kind="flavor" title="Sabor" options={flavors} value={[selection.flavor]}
        onChange={(id) => setSelection({ ...selection, flavor: id })} />
      {toppings.length > 0 && <ChoiceGroup kind="topping" title="Toppings (opcional)" options={toppings} value={selection.toppings}
        onChange={(id) => setSelection({
          ...selection,
          toppings: selection.toppings.includes(id) ? selection.toppings.filter((value) => value !== id) : [...selection.toppings, id],
        })} />}
      <label className="quantity-field">
        <span>Cantidad</span>
        <input type="number" min={1} max={maxQuantity} step={1} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      </label>
    </div>
    <aside className="order-summary builder-summary" aria-labelledby="builder-summary-heading">
      <span className="catalog-icon"><IceCreamCone size={29} strokeWidth={1.5} aria-hidden /></span>
      <h2 id="builder-summary-heading">Tu helado</h2>
      <p>{selected ? selected.map((option) => option.name).join(" · ") : "Elige una presentación y un sabor."}</p>
      <div className="summary-row">
        <span>Subtotal</span>
        <output aria-live="polite">{total === null ? "—" : formatPrice(total)}</output>
      </div>
      <AddToCart item={total === null ? null : { action: "add-custom", quantity: count, ...selection }} />
    </aside>
  </div>;
}
