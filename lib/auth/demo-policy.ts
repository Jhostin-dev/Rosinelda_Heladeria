export type DemoCapabilities = { client: boolean; staff: boolean };

function isolatedDatabaseHost(value: string | undefined) {
  if (!value?.trim()) return false;
  try {
    const url = new URL(value.trim().replace(/^(libsql|turso):/i, "https:"));
    return /^rosinelda-(?:ops|admin)-demo-/.test(url.hostname);
  } catch {
    return false;
  }
}

// La demostración solo se habilita de forma explícita sobre una base Turso
// aislada. El host se verifica en el servidor para que una bandera mal
// configurada nunca abra accesos demo contra la base comercial.
export function demoCapabilities(input: {
  databaseUrl?: string;
  unified?: string;
  staff?: string;
}): DemoCapabilities {
  const client = isolatedDatabaseHost(input.databaseUrl) && input.unified === "1";
  return { client, staff: client && input.staff === "1" };
}

export function isDemoMarker(value: string | null | undefined) {
  return value === "demo-isolated";
}
