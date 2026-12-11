import { useId } from "react";
import { Check } from "lucide-react";
import { formatPrice } from "@/lib/money";
import { maxToppings, type BuilderOption, type OptionKind } from "@/lib/builder/model";
import { OptionArt } from "./builder-art/option-art";

export function BuilderChoiceGroup({ kind, title, options, value, onChange }: {
  kind: OptionKind;
  title: string;
  options: readonly BuilderOption[];
  value: readonly string[];
  onChange: (id: string) => void;
}) {
  const titleId = useId();
  const multiple = kind === "topping";
  return <fieldset className={"builder-group builder-group-" + kind}>
    <legend>{title}{multiple && <span>Opcional</span>}</legend>
    <div className="builder-options">
      {options.map((option) => {
        const priceId = titleId + "-" + option.id;
        const checked = value.includes(option.id);
        return <label className="builder-option" key={option.id}>
          <input className="sr-only" type={multiple ? "checkbox" : "radio"} name={kind} value={option.id}
            checked={checked} disabled={multiple && value.length >= maxToppings && !checked}
            aria-label={option.name} aria-describedby={priceId} onChange={() => onChange(option.id)} />
          <span className="builder-option-art"><OptionArt option={option} /></span>
          <span className="builder-option-copy">
            <span className="builder-option-name">{option.name}</span>
            <span id={priceId} className="builder-option-price">+{formatPrice(option.priceInCents)}</span>
          </span>
          <span className="builder-option-check" aria-hidden><Check size={13} strokeWidth={3} /></span>
        </label>;
      })}
    </div>
  </fieldset>;
}
