export class PosRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function posRequest<T>(query = "", data?: object): Promise<T> {
  const response = await fetch("/api/caja" + query, data ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), cache: "no-store",
  } : { cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new PosRequestError(body.error ?? "No se pudo completar la operación.", response.status);
  return body as T;
}

export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "No se pudo completar la operación.";
}
