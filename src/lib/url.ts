type Params = Record<string, string | string[] | undefined>;

/** Copies the current search params with some keys changed (null removes a key). */
export function withParams(
  pathname: string,
  current: Params,
  changes: Record<string, string | number | null>,
) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(current)) {
    if (typeof v === "string" && v) sp.set(k, v);
  }
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === "") sp.delete(k);
    else sp.set(k, String(v));
  }
  const qs = sp.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
