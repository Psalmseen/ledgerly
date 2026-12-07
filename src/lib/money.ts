// Money is stored as integer minor units (cents) to avoid float rounding.

export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) throw new Error("Amount must be a finite number");
  return Math.round(amount * 100);
}

export function formatMoney(cents: number, currency = "USD", locale = "en-US"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}

/** Tax on an amount, with the rate in basis points (750 = 7.5%), rounded half up. */
export function taxCents(subtotalCents: number, rateBps: number): number {
  return Math.round((subtotalCents * rateBps) / 10_000);
}
