import "server-only";
import { sql } from "drizzle-orm";
import { orgCounter } from "@/db/schema";
import type { Tx } from "@/lib/db-types";

/**
 * Next number in an organization's sequence (1, 2, 3…). Runs inside the
 * caller's transaction: the upsert row-locks the counter, so concurrent
 * callers queue up and a rolled-back transaction leaves no gap.
 */
export async function nextNumber(
  tx: Tx,
  organizationId: string,
  kind: "order" | "invoice" | "purchase",
) {
  const [row] = await tx
    .insert(orgCounter)
    .values({ organizationId, kind, value: 1 })
    .onConflictDoUpdate({
      target: [orgCounter.organizationId, orgCounter.kind],
      set: { value: sql`${orgCounter.value} + 1` },
    })
    .returning({ value: orgCounter.value });
  return row.value;
}
