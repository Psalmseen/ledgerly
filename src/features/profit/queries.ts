import "server-only";
import { and, eq, gte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { bill, invoice, orderItem } from "@/db/schema";
import type { ExpenseCategory } from "@/features/bills/schemas";

export type ProfitMonth = {
  month: string;
  label: string;
  revenueCents: number;
  cogsCents: number;
  grossCents: number;
  opexCents: number;
  netCents: number;
  opexByCategory: Partial<Record<ExpenseCategory, number>>;
};

function monthStart(d: Date, offset = 0) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
}
const monthKey = (col: unknown) =>
  sql<string>`to_char(date_trunc('month', ${col} at time zone 'UTC'), 'YYYY-MM')`;

/**
 * Profit and loss per calendar month (accrual basis, UTC), oldest first.
 * - Revenue: invoices issued that month, before tax, excluding void ones.
 * - Cost of goods sold: what the invoiced items cost when they left stock.
 * - Operating expenses: non-stock bills by the date they were incurred.
 * Stock purchases are not expenses here: they reach profit as cost of goods
 * when the stock sells, so buying stock doesn't look like a loss.
 */
export async function profitByMonth(
  organizationId: string,
  months = 12,
  now = new Date(),
): Promise<ProfitMonth[]> {
  const from = monthStart(now, -(months - 1));
  const live = and(eq(invoice.organizationId, organizationId), ne(invoice.status, "void"));

  const [revenue, cogs, opex] = await Promise.all([
    db
      .select({
        month: monthKey(invoice.issuedAt),
        cents: sql<number>`sum(${invoice.subtotalCents})::int`,
      })
      .from(invoice)
      .where(and(live, gte(invoice.issuedAt, from)))
      .groupBy(sql`1`),
    db
      .select({
        month: monthKey(invoice.issuedAt),
        cents: sql<number>`sum(${orderItem.quantity} * ${orderItem.unitCostCents})::int`,
      })
      .from(orderItem)
      .innerJoin(invoice, eq(invoice.orderId, orderItem.orderId))
      .where(and(live, gte(invoice.issuedAt, from)))
      .groupBy(sql`1`),
    db
      .select({
        month: monthKey(bill.incurredAt),
        category: bill.category,
        cents: sql<number>`sum(${bill.amountCents})::int`,
      })
      .from(bill)
      .where(
        and(
          eq(bill.organizationId, organizationId),
          ne(bill.status, "void"),
          ne(bill.category, "inventory"),
          gte(bill.incurredAt, from),
        ),
      )
      .groupBy(sql`1`, bill.category),
  ]);

  const rev = new Map(revenue.map((r) => [r.month, r.cents]));
  const cost = new Map(cogs.map((r) => [r.month, r.cents]));
  const spend = new Map<string, Partial<Record<ExpenseCategory, number>>>();
  for (const r of opex) {
    const m = spend.get(r.month) ?? {};
    m[r.category] = r.cents;
    spend.set(r.month, m);
  }

  return Array.from({ length: months }, (_, i) => {
    const d = monthStart(now, -(months - 1) + i);
    const key = d.toISOString().slice(0, 7);
    const revenueCents = rev.get(key) ?? 0;
    const cogsCents = cost.get(key) ?? 0;
    const opexByCategory = spend.get(key) ?? {};
    const opexCents = Object.values(opexByCategory).reduce((s, c) => s + (c ?? 0), 0);
    const grossCents = revenueCents - cogsCents;
    return {
      month: key,
      label: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
      revenueCents,
      cogsCents,
      grossCents,
      opexCents,
      netCents: grossCents - opexCents,
      opexByCategory,
    };
  });
}

/** Sums a run of months into one period. */
export function sumMonths(rows: ProfitMonth[]) {
  const t = {
    revenueCents: 0,
    cogsCents: 0,
    grossCents: 0,
    opexCents: 0,
    netCents: 0,
    opexByCategory: {} as Partial<Record<ExpenseCategory, number>>,
  };
  for (const r of rows) {
    t.revenueCents += r.revenueCents;
    t.cogsCents += r.cogsCents;
    t.grossCents += r.grossCents;
    t.opexCents += r.opexCents;
    t.netCents += r.netCents;
    for (const [k, v] of Object.entries(r.opexByCategory) as [ExpenseCategory, number][]) {
      t.opexByCategory[k] = (t.opexByCategory[k] ?? 0) + v;
    }
  }
  return t;
}

/** Margin as a percentage of revenue, or null when there was no revenue. */
export const margin = (partCents: number, revenueCents: number) =>
  revenueCents > 0 ? (partCents / revenueCents) * 100 : null;
