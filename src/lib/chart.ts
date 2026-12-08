/** "Nice" axis ticks from 0 to at least `max` (1, 2, 2.5 or 5 × 10^n steps). */
export function niceTicks(max: number, target = 4): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / target;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough)!;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => +(i * step).toFixed(10));
}

/** Compact money for axes and tiles: $950, $12.4K, $1.2M. */
export function compactMoney(cents: number, currency = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(cents / 100);
}

/** Ticks spanning negative and positive values with one shared step, including 0. */
export function signedTicks(min: number, max: number, target = 4): number[] {
  const span = Math.max(max, 0) - Math.min(min, 0);
  if (span <= 0) return [0, 1];
  const base = niceTicks(span, target);
  const step = base[1] - base[0];
  const lo = Math.floor(Math.min(min, 0) / step) * step;
  const hi = Math.ceil(Math.max(max, 0) / step) * step;
  return Array.from(
    { length: Math.round((hi - lo) / step) + 1 },
    (_, i) => +(lo + i * step).toFixed(10),
  );
}
