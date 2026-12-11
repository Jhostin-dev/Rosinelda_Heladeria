export function currentPeriod() {
  const now = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return { from: `${year}-${month}-01`, to: now.toISOString().slice(0, 10) };
}
