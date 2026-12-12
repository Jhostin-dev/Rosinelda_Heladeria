import "server-only";
import { randomUUID } from "node:crypto";
import type { Client } from "@libsql/client/web";
import type { Staff } from "@/lib/pos/auth";
import { AdminError, adminWrite } from "./context";

function categoryName(value: FormDataEntryValue | null) {
  const name = String(value ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60 || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new AdminError("Escribe un nombre de categoría de 2 a 60 caracteres.");
  }
  return name;
}

export async function updateCategory(db: Client, staff: Staff, form: FormData) {
  const action = form.get("action");
  if (action !== "create" && action !== "toggle") throw new AdminError("Operación de categoría inválida.");
  return adminWrite(db, staff, async (tx) => {
    if (action === "create") {
      const name = categoryName(form.get("name"));
      const normalized = name.normalize("NFC").toLocaleLowerCase("es");
      const duplicate = (await tx.execute({ sql: "SELECT id,name FROM categories" })).rows
        .find((row) => String(row.name).normalize("NFC").toLocaleLowerCase("es") === normalized);
      if (duplicate) throw new AdminError("Ya existe una categoría con ese nombre.", 409);
      const id = randomUUID();
      await tx.execute({ sql: "INSERT INTO categories(id,name,active) VALUES(?,?,1)", args: [id, name] });
      await tx.execute({
        sql: "INSERT INTO admin_category_changes(category_id,staff_id,snapshot) VALUES(?,?,?)",
        args: [id, staff.id, JSON.stringify({ name, active: true })],
      });
      return id;
    }

    const id = String(form.get("id") ?? "");
    if (!/^[\w-]{1,64}$/.test(id)) throw new AdminError("Categoría inválida.");
    const active = form.get("active") === "1";
    const [current] = (await tx.execute({ sql: "SELECT name FROM categories WHERE id=?", args: [id] })).rows;
    if (!current) throw new AdminError("La categoría ya no existe.", 404);
    await tx.execute({ sql: "UPDATE categories SET active=? WHERE id=?", args: [Number(active), id] });
    await tx.execute({
      sql: "INSERT INTO admin_category_changes(category_id,staff_id,snapshot) VALUES(?,?,?)",
      args: [id, staff.id, JSON.stringify({ name: String(current.name), active })],
    });
    return id;
  });
}
