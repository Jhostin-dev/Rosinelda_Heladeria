"use client";

import { useState } from "react";
import { AdminForm } from "./admin-form";

type Ingredient = { id: string; name: string; unit: string; minimum: number };

export function InventoryForm({ branch, ingredients, minimum = false }: {
  branch: string; ingredients: Ingredient[]; minimum?: boolean;
}) {
  const [selected, setSelected] = useState(ingredients[0]?.id ?? "");
  const ingredient = ingredients.find((item) => item.id === selected);
  if (!ingredient) return <p>Agrega un ingrediente antes de gestionar existencias.</p>;
  return <AdminForm endpoint="inventario" reset={!minimum} submit={minimum ? "Guardar mínimo" : "Registrar entrada"}>
    <input type="hidden" name="branch" value={branch} />
    <input type="hidden" name="action" value={minimum ? "minimum" : "receive"} />
    <label>Ingrediente<select name="ingredient" value={selected} onChange={(event) => setSelected(event.target.value)}>
      {ingredients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <label>Unidad<input name="unit" value={ingredient.unit} readOnly /></label>
    <label>{minimum ? "Stock mínimo" : "Cantidad recibida"}
      <input key={ingredient.id + ":" + (minimum ? ingredient.minimum : "")} name="amount" type="number"
        min={minimum ? 0 : 1} max={100000000} step={1} defaultValue={minimum ? ingredient.minimum : undefined} required />
    </label>
    {!minimum && <label>Motivo o referencia<input name="reason" minLength={3} maxLength={200} required /></label>}
  </AdminForm>;
}
