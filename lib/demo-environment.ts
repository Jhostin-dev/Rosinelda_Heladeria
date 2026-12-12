import "server-only";

export function isDemoEnvironment() {
  return process.env.ROSINELDA_DATA_MODE === "demo";
}
