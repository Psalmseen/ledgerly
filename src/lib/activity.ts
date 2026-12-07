import "server-only";
import type { Db } from "@/db";
import { activityLog } from "@/db/schema";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

export type Diff = Record<string, { from: unknown; to: unknown }>;

/** Field-by-field changes between two records, for the given keys. */
export function diffRecords<T extends Record<string, unknown>>(
  before: T,
  after: Partial<T>,
  keys: (keyof T)[],
): Diff {
  const diff: Diff = {};
  for (const key of keys) {
    if (!(key in after)) continue;
    const from = before[key] ?? null;
    const to = after[key] ?? null;
    if (JSON.stringify(from) !== JSON.stringify(to)) diff[key as string] = { from, to };
  }
  return diff;
}

export async function logActivity(
  db: Executor,
  entry: {
    organizationId: string;
    actorId: string;
    entityType: "customer" | "product" | "stock" | "order" | "invoice" | "payment";
    entityId: string;
    action: string;
    summary: string;
    diff?: Diff;
  },
) {
  await db.insert(activityLog).values({
    ...entry,
    diff: entry.diff && Object.keys(entry.diff).length ? entry.diff : null,
  });
}
