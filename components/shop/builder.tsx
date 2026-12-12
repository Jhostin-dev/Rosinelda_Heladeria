"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { maxQuantity, optionTotal, selectedOptions, type BuilderOption, type Selection } from "@/lib/builder/model";
import { formatPrice } from "@/lib/money";
import { AddToCart } from "./add-to-cart";
import { BuilderChoiceGroup } from "./builder-choice-group";
import { BuilderPreview, type BuilderViewMode } from "./builder-preview";

function QuantitySelector({ value, onChange }: { value: string; onChange: (quantity: string) => void }) {
  const count = Number(value);
  function step(delta: number) {
    const current = Number.isInteger(count) && count >= 1 ? count : 1;
    onChange(String(Math.max(1, Math.min(maxQuantity, current + delta))));
  }

  return <div className="builder-quantity">
    <label htmlFor="builder-quantity">Cantidad</label>
    <div className="builder-stepper">
      <Button type="button" variant="icon" aria-label="Reducir cantidad" disabled={count <= 1} onClick={() => step(-1)}>
        <Minus size={16} aria-hidden />
      </Button>
      <input id="builder-quantity" type="number" inputMode="numeric" min={1} max={maxQuantity}
        step={1} value={value} onChange={(event) => onChange(event.target.value)}
        onBlur={() => onChange(String(Number.isInteger(count) ? Math.max(1, Math.min(maxQuantity, count)) : 1))} />
      <Button type="button" variant="icon" aria-label="Aumentar cantidad" disabled={count >= maxQuantity} onClick={() => step(1)}>
        <Plus size={16} aria-hidden />
      </Button>
    </div>
  </div>;
}

export function Builder({ options }: { options: readonly BuilderOption[] }) {
  const presentations = options.filter((option) => option.kind === "presentation");
  const flavors = options.filter((option) => option.kind === "flavor");
  const toppings = options.filter((option) => option.kind === "topping");
  const [selection, setSelection] = useState<Selection>({
    presentation: presentations[0]?.id ?? "",
    flavor: flavors[0]?.id ?? "",
    toppings: [],
  });
  const [quantity, setQuantity] = useState("1");
  const [viewMode, setViewMode] = useState<BuilderViewMode>("realistic");
  const selected = selectedOptions(options, selection);
  const presentation = presentations.find((option) => option.id === selection.presentation);
  const flavor = flavors.find((option) => option.id === selection.flavor);
  const selectedToppings = toppings.filter((option) => selection.toppings.includes(option.id));
  const count = Number(quantity);
  const validQuantity = Number.isInteger(count) && count >= 1 && count <= maxQuantity;
  const subtotal = selected && validQuantity ? optionTotal(selected) * count : null;
  const summary = selected ? selected.map((option) => option.name).join(" · ") : "Elige una presentación y un sabor.";

  return <div className="builder-layout">
    {presentation && flavor && <BuilderPreview presentation={presentation} flavor={flavor} toppings={selectedToppings} subtotal={subtotal} mode={viewMode} onModeChange={setViewMode} />}
    <div className="builder-controls">
      {options.some((option) => option.demo) && <p className="demo-label builder-demo">Opciones y precios de demostración</p>}
      <BuilderChoiceGroup kind="presentation" title="Presentación" options={presentations} value={[selection.presentation]}
        onChange={(id) => setSelection((previous) => ({ ...previous, presentation: id }))} />
      <BuilderChoiceGroup kind="flavor" title="Sabor" options={flavors} value={[selection.flavor]}
        onChange={(id) => setSelection((previous) => ({ ...previous, flavor: id }))} />
      {toppings.length > 0 && <BuilderChoiceGroup kind="topping" title="Toppings" options={toppings} value={selection.toppings}
        onChange={(id) => setSelection((previous) => ({
          ...previous,
          toppings: previous.toppings.includes(id) ? previous.toppings.filter((value) => value !== id) : [...previous.toppings, id],
        }))} />}
      <section className="builder-summary" aria-labelledby="builder-summary-heading">
        <QuantitySelector value={quantity} onChange={setQuantity} />
        <div className="builder-summary-selection">
          <h2 id="builder-summary-heading">Tu selección</h2>
          <p>{summary}</p>
        </div>
        <div className="builder-summary-total">
          <span>Subtotal</span>
          <output aria-live="polite" aria-label="Subtotal del helado">{subtotal === null ? "—" : formatPrice(subtotal)}</output>
        </div>
        <AddToCart item={subtotal === null ? null : { action: "add-custom", quantity: count, ...selection }} />
      </section>
    </div>
  </div>;
}
