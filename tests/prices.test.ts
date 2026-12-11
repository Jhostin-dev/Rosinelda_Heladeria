import assert from "node:assert/strict";
import test from "node:test";
import { optionTotal, selectedOptions, type BuilderOption } from "../lib/builder/model";
import { cartTotals, parseCartMutation } from "../lib/cart/model";

const options = [
  { id: "copa", kind: "presentation", name: "Copa", priceInCents: 125, demo: true, recipeId: "servir-copa" },
  { id: "vainilla", kind: "flavor", name: "Vainilla", priceInCents: 150, demo: true, recipeId: "porcion-vainilla" },
  { id: "chispas", kind: "topping", name: "Chispas", priceInCents: 50, demo: true, recipeId: "porcion-chispas" },
] satisfies (BuilderOption & { recipeId: string })[];

const selection = { presentation: "copa", flavor: "vainilla", toppings: ["chispas"] };

test("copa de vainilla con chispas cuesta 325 centavos y conserva las tres recetas", () => {
  const selected = selectedOptions(options, selection);
  assert(selected);
  assert.equal(optionTotal(selected), 325);
  assert.deepEqual(selected.map((option) => option.recipeId), ["servir-copa", "porcion-vainilla", "porcion-chispas"]);
});

test("el constructor rechaza opciones ausentes, colocadas en otro grupo o repetidas", () => {
  assert.equal(selectedOptions(options.slice(0, 2), selection), null);
  assert.equal(selectedOptions(options, { ...selection, flavor: "copa" }), null);
  assert.equal(selectedOptions(options, { ...selection, toppings: ["chispas", "chispas"] }), null);
});

test("la solicitud de carrito conserva identificadores y cantidad, no el importe del navegador", () => {
  const request = { action: "add-custom", ...selection, quantity: 1 } as const;
  assert.deepEqual(parseCartMutation({ ...request, unitPriceInCents: 1 }), request);
  assert.equal(parseCartMutation({ ...request, quantity: 1.5 }), null);
});

test("el carrito redondea el IVA una sola vez sobre el subtotal en centavos", () => {
  const items = [{ key: "copa", name: "Copa", description: "", unitPriceInCents: 325, quantity: 1, demo: true }];
  assert.deepEqual(cartTotals(items, 1500), { items, subtotal: 325, tax: 49, total: 374, taxBps: 1500 });
});
