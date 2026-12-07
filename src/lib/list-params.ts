import { z } from "zod";

export const PAGE_SIZE = 20;

/**
 * Parses list-page search params (?q=&page=&sort=&status=) into safe values.
 * `sort` is a column key from `sortable`, prefixed with "-" for descending.
 */
export function parseListParams<const S extends readonly [string, ...string[]]>(
  raw: Record<string, string | string[] | undefined>,
  sortable: S,
  defaultSort: `${"" | "-"}${S[number]}`,
) {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const q = (one(raw.q) ?? "").trim().slice(0, 100);
  const page = z.coerce.number().int().min(1).catch(1).parse(one(raw.page));
  const status = z.enum(["active", "archived", "all"]).catch("active").parse(one(raw.status));

  const sortRaw = one(raw.sort) ?? defaultSort;
  const desc = sortRaw.startsWith("-");
  const key = desc ? sortRaw.slice(1) : sortRaw;
  const sort = (sortable as readonly string[]).includes(key)
    ? { key: key as S[number], desc }
    : {
        key: defaultSort.replace(/^-/, "") as S[number],
        desc: defaultSort.startsWith("-"),
      };

  return { q, page, status, sort, pageSize: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE };
}

export type ListParams = ReturnType<typeof parseListParams>;

/** Escapes % and _ so user input is matched literally in ILIKE. */
export function likePattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
