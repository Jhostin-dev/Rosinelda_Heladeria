"use client";

import { AdminForm } from "./admin-form";

export type ManagedCategory = { id: string; name: string; active: boolean };

export function CategoryManager({ categories }: { categories: ManagedCategory[] }) {
  return <section className="pos-card" aria-labelledby="category-manager-title">
    <h2 id="category-manager-title">Categorías del catálogo</h2>
    <p>Desactivar una categoría la retira de la caja y del catálogo público, pero conserva sus productos e historial.</p>
    <ul className="admin-product-list" tabIndex={0} aria-label="Categorías del catálogo">
      {categories.map((category) => <li key={category.id}>
        <span>{category.name} · {category.active ? "Activa" : "Inactiva"}</span>
        <AdminForm endpoint="categorias" submit={category.active ? "Desactivar" : "Activar"}>
          <input type="hidden" name="action" value="toggle" />
          <input type="hidden" name="id" value={category.id} />
          <input type="hidden" name="active" value={category.active ? "0" : "1"} />
        </AdminForm>
      </li>)}
    </ul>
    <h3>Nueva categoría</h3>
    <AdminForm endpoint="categorias" submit="Crear categoría" reset>
      <input type="hidden" name="action" value="create" />
      <label>Nombre de la categoría<input name="name" minLength={2} maxLength={60} required /></label>
    </AdminForm>
  </section>;
}
