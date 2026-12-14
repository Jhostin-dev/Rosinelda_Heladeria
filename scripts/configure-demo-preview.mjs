import { spawnSync } from "node:child_process";
import { connectDemo, required } from "./video-demo.mjs";

const branch = "release/vibethon-demo-final";
const cli = process.argv[2];
if (!cli || !process.argv.includes("--configure-preview")) throw new Error("Indica Vercel CLI y --configure-preview.");
const db = await connectDemo();
try {
  const version = await db.execute("SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1");
  if (version.rows[0]?.name !== "022_pos_preparation.sql") throw new Error("Versión demo incompatible.");
} finally {
  db.close();
}

function api(path, body) {
  const args = [cli, "api", path, "--scope", "jhostin-dev"];
  if (body) args.push("-X", "POST", "--input", "-");
  const result = spawnSync(process.execPath, args, {
    input: body ? JSON.stringify(body) : undefined, encoding: "utf8", timeout: 60000,
  });
  if (result.status !== 0) throw new Error("Vercel rechazó la operación. Revisa los permisos y el ámbito de la rama.");
  return JSON.parse(result.stdout);
}
const project = api("/v9/projects/rosinelda-heladeria");
if (project.name !== "rosinelda-heladeria" || project.link?.productionBranch === branch ||
    project.ssoProtection?.deploymentType !== "all_except_custom_domains") {
  throw new Error("Comprueba la rama y Vercel Authentication.");
}
const values = {
  ...Object.fromEntries(required.map(key => [key, process.env[key]])),
  DEMO_UNIFIED_LOGIN: "1", DEMO_STAFF_LOGIN: "1", ROSINELDA_DATA_MODE: "demo",
  DEMO_IDENTITIES: "1", STAFF_CODE_LOGIN: "0",
};
function scopedKeys() {
  const { envs } = api("/v9/projects/" + project.id + "/env");
  return new Set(envs.filter(item => item.gitBranch === branch &&
    item.target.length === 1 && item.target[0] === "preview").map(item => item.key));
}
const existing = scopedKeys();
const missing = Object.entries(values).filter(([key]) => !existing.has(key));
for (const [key, value] of missing) {
  console.log("Configurando", key);
  api("/v10/projects/" + project.id + "/env", {
    key, value, type: "sensitive", target: ["preview"], gitBranch: branch,
  });
}
const configured = scopedKeys();
const absent = Object.keys(values).filter(key => !configured.has(key));
if (absent.length) throw new Error("Faltan variables de rama: " + absent.join(", "));
console.log("Preview protegido:", branch, "con", Object.keys(values).length, "variables de rama.");
