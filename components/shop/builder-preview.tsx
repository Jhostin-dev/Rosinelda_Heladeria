import { IceCreamSvg } from "./builder-art/ice-cream-svg";
import { PhotoBuilder } from "./builder-art/photo-builder";
import { baseArt, scoopArt, toppingArt } from "./builder-art/visuals";
import type { BuilderOption } from "@/lib/builder/model";
import { formatPrice } from "@/lib/money";

export type BuilderViewMode = "photo" | "classic";

export function BuilderPreview({ presentation, flavor, toppings, subtotal, mode, onModeChange }: {
  presentation: BuilderOption;
  flavor: BuilderOption;
  toppings: readonly BuilderOption[];
  subtotal: number | null;
  mode: BuilderViewMode;
  onModeChange: (mode: BuilderViewMode) => void;
}) {
  const title = "Helado de " + flavor.name.toLocaleLowerCase("es");
  const detail = [presentation.name, ...toppings.map((topping) => topping.name)].join(" · ");
  const toppingsArt = [...new Set(toppings.map(toppingArt))];
  const artProps = { base: baseArt(presentation), flavor: scoopArt(flavor), toppings: toppingsArt, label: title + " · " + detail };

  return <figure className="builder-preview">
    <div className={mode === "photo" ? "builder-stage builder-stage-photo" : "builder-stage"}>
      {mode === "classic" && <>
        <span className="builder-stage-star star-top" aria-hidden />
        <span className="builder-stage-star star-bottom" aria-hidden />
      </>}
      {mode === "photo" ? <PhotoBuilder {...artProps} /> : <IceCreamSvg {...artProps} />}
      <div className="builder-view-toggle" role="group" aria-label="Estilo de la vista previa">
        <button type="button" className={mode === "photo" ? "is-active" : ""} aria-pressed={mode === "photo"}
          onClick={() => onModeChange("photo")}>Foto</button>
        <button type="button" className={mode === "classic" ? "is-active" : ""} aria-pressed={mode === "classic"}
          onClick={() => onModeChange("classic")}>Clásico</button>
      </div>
    </div>
    <figcaption className="builder-preview-caption">
      <div>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
      <p className="builder-preview-price"><strong>{subtotal === null ? "—" : formatPrice(subtotal)}</strong></p>
    </figcaption>
  </figure>;
}
