"use client";

import { useState } from "react";
import { AdminForm } from "./admin-form";

type Ingredient = { id: string; name: string; unit: string; minimum: number };
type Branch = { id: string; name: string };

export function InventoryWasteForm({ branch, ingredients }: { branch: string; ingredients: Ingredient[] }) {
  const [selected, setSelected] = useState(ingredients[0]?.id ?? "");
  const ingredient = ingredients.find((item) => item.id === selected);
  if (!ingredient) return <p>Agrega un ingrediente antes de registrar mermas.</p>;
  return <AdminForm endpoint="inventario" reset submit="Registrar merma">
    <input type="hidden" name="branch" value={branch} />
    <input type="hidden" name="action" value="waste" />
    <label>Ingrediente<select name="ingredient" value={selected} onChange={(event) => setSelected(event.target.value)}>
      {ingredients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <label>Unidad<input name="unit" value={ingredient.unit} readOnly /></label>
    <label>Cantidad desperdiciada<input key={ingredient.id} name="amount" type="number" min={1}
      max={100000000} step={1} required /></label>
    <label>Motivo de la merma<input name="reason" minLength={3} maxLength={200}
      placeholder="Producto vencido, rotura, derrame" required /></label>
  </AdminForm>;
}

export function InventoryTransferForm({ branch, branches, ingredients }: {
  branch: string; branches: Branch[]; ingredients: Ingredient[];
}) {
  const destinations = branches.filter((item) => item.id !== branch);
  const [selected, setSelected] = useState(ingredients[0]?.id ?? "");
  const ingredient = ingredients.find((item) => item.id === selected);
  if (!destinations.length) return <p>Habilita otra sucursal para registrar transferencias.</p>;
  if (!ingredient) return <p>Agrega un ingrediente antes de registrar transferencias.</p>;
  return <AdminForm endpoint="inventario" reset submit="Transferir existencias">
    <input type="hidden" name="branch" value={branch} />
    <input type="hidden" name="action" value="transfer" />
    <label>Sucursal de destino<select name="toBranch" defaultValue={destinations[0]?.id}>
      {destinations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <label>Ingrediente<select name="ingredient" value={selected} onChange={(event) => setSelected(event.target.value)}>
      {ingredients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <label>Unidad<input name="unit" value={ingredient.unit} readOnly /></label>
    <label>Cantidad a transferir<input key={ingredient.id} name="amount" type="number" min={1} max={100000000} step={1} required /></label>
    <label>Motivo o referencia<input name="reason" minLength={3} maxLength={200} required /></label>
  </AdminForm>;
}
