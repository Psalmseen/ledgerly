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

/** Zod-friendly parser for a money string typed in a form ("1,299.50" -> 129950). */
export function parseMoneyInput(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? toCents(value) : undefined;
  if (typeof value !== "string") return undefined;
  const cleaned = value.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return undefined;
  return toCents(Number(cleaned));
}

/** Cents back to a plain form value ("1299.50"). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}
