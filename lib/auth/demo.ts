import "server-only";
import { demoCapabilities } from "./demo-policy";

// Credenciales de la cuenta ficticia del seed. Solo se usan en el servidor y
// únicamente cuando el entorno aislado habilita la demo.
export const demoClientCredentials = {
  email: "cliente@demo.rosinelda",
  password: "Rosinelda2026!",
};

export function demoAccess() {
  return demoCapabilities({
    databaseUrl: process.env.TURSO_DATABASE_URL,
    unified: process.env.DEMO_UNIFIED_LOGIN,
    staff: process.env.DEMO_STAFF_LOGIN,
  });
}
