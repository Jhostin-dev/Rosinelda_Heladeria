const usd = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });

export function formatPrice(cents: number) {
  return usd.format(cents / 100);
}
