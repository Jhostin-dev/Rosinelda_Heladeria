import { IceCreamSvg } from "./builder-art/ice-cream-svg";
import { baseArt, scoopArt, toppingArt } from "./builder-art/visuals";
import type { BuilderOption } from "@/lib/builder/model";
import { formatPrice } from "@/lib/money";

export function BuilderPreview({ presentation, flavor, toppings, subtotal }: {
  presentation: BuilderOption;
  flavor: BuilderOption;
  toppings: readonly BuilderOption[];
  subtotal: number | null;
}) {
  const title = "Helado de " + flavor.name.toLocaleLowerCase("es");
  const detail = [presentation.name, ...toppings.map((topping) => topping.name)].join(" · ");
  const toppingsArt = [...new Set(toppings.map(toppingArt))];
  return <figure className="builder-preview">
    <div className="builder-stage">
      <span className="builder-stage-star star-top" aria-hidden />
      <span className="builder-stage-star star-bottom" aria-hidden />
      <IceCreamSvg base={baseArt(presentation)} flavor={scoopArt(flavor)}
        toppings={toppingsArt} label={title + " · " + detail} />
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
