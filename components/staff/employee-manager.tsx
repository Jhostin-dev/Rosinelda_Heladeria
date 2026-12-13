"use client";

import { AdminForm } from "./admin-form";

type Branch = { id: string; name: string };
type Employee = {
  id: string;
  role: "admin" | "cashier" | "kitchen";
  active: boolean;
  name: string;
  email: string;
  username: string;
  branches: string;
  createdAt: string;
  lastLoginAt: string | null;
};

export function EmployeeManager({ employees, branches }: { employees: Employee[]; branches: Branch[] }) {
  return <>
    <section className="pos-card" aria-labelledby="employee-create-title">
      <h2 id="employee-create-title">Nueva cuenta de personal</h2>
      <p>Elige el rol y las sucursales a las que tendrá acceso esta persona.</p>
      <AdminForm endpoint="empleados" submit="Crear cuenta" reset>
        <input type="hidden" name="action" value="create" />
        <div className="admin-inventory-grid">
          <label>Nombre completo<input name="name" minLength={2} maxLength={80} required /></label>
          <label>Correo electrónico<input name="email" type="email" maxLength={254} required /></label>
          <label>Usuario<input name="username" minLength={3} maxLength={32} pattern="[a-zA-Z0-9._-]+" required /></label>
          <label>Rol<select name="role" defaultValue="cashier" required>
            <option value="cashier">Cajero</option>
            <option value="kitchen">Cocina</option>
            <option value="admin">Administrador</option>
          </select></label>
          <label>Contraseña temporal<input name="password" type="password" minLength={12} maxLength={128}
            autoComplete="new-password" required /></label>
        </div>
        <fieldset>
          <legend>Sucursales autorizadas</legend>
          <p>Un cajero o cocinero necesita al menos una. Un administrador accede a toda la organización.</p>
          <div className="admin-inventory-grid">
            {branches.map((branch) => <label className="admin-check" key={branch.id}>
              <input type="checkbox" name="branch" value={branch.id} /> {branch.name}
            </label>)}
          </div>
        </fieldset>
      </AdminForm>
    </section>

    <section className="pos-card" aria-labelledby="employee-list-title">
      <h2 id="employee-list-title">Cuentas de personal</h2>
      {employees.length ? <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="Cuentas de personal">
        <table>
          <thead><tr><th scope="col">Nombre</th><th scope="col">Usuario</th><th scope="col">Rol</th><th scope="col">Sucursales</th><th scope="col">Estado</th><th scope="col">Alta</th><th scope="col">Último acceso</th><th scope="col">Acciones</th></tr></thead>
          <tbody>{employees.map((employee) => <tr key={employee.id}>
            <td>{employee.name}<br /><small>{employee.email}</small></td>
            <td>{employee.username}</td>
            <td>{employee.role === "admin" ? "Administrador" : employee.role === "kitchen" ? "Cocina" : "Cajero"}</td>
            <td>{employee.branches || "Toda la organización"}</td>
            <td>{employee.active ? "Activa" : "Desactivada"}</td>
            <td>{employee.createdAt}</td>
            <td>{employee.lastLoginAt ?? "Sin acceso"}</td>
            <td>
              <div className="admin-inventory-grid">
                <AdminForm endpoint="empleados" submit={employee.active ? "Desactivar" : "Reactivar"}>
                  <input type="hidden" name="action" value={employee.active ? "deactivate" : "reactivate"} />
                  <input type="hidden" name="id" value={employee.id} />
                </AdminForm>
                <AdminForm endpoint="empleados" submit="Cambiar contraseña" reset>
                  <input type="hidden" name="action" value="password" />
                  <input type="hidden" name="id" value={employee.id} />
                  <label>Nueva contraseña<input name="password" type="password" minLength={12} maxLength={128}
                    autoComplete="new-password" required /></label>
                </AdminForm>
              </div>
            </td>
          </tr>)}</tbody>
        </table>
      </div> : <p>No hay cuentas individuales en esta organización.</p>}
    </section>
  </>;
}
