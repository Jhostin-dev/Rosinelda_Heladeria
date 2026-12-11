export const optionKinds = ["presentation", "flavor", "topping"] as const;
export type OptionKind = typeof optionKinds[number];
export const maxQuantity = 99;
export const maxToppings = 12;

export type BuilderOption = {
  id: string;
  kind: OptionKind;
  name: string;
  priceInCents: number;
  demo: boolean;
};

export type Selection = { presentation: string; flavor: string; toppings: string[] };

export function selectedOptions<T extends BuilderOption>(options: readonly T[], selection: Selection) {
  const presentation = options.find((option) => option.kind === "presentation" && option.id === selection.presentation);
  const flavor = options.find((option) => option.kind === "flavor" && option.id === selection.flavor);
  const toppingIds = new Set(selection.toppings);
  const toppings = options.filter((option) => option.kind === "topping" && toppingIds.has(option.id));

  if (!presentation || !flavor || toppings.length !== selection.toppings.length || toppings.length > maxToppings) return null;
  return [presentation, flavor, ...toppings];
}

export function optionTotal(options: readonly BuilderOption[]) {
  return options.reduce((cents, option) => cents + option.priceInCents, 0);
}
