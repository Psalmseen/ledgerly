import "server-only";
import { and, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLog,
  customer,
  invoice,
  orderItem,
  payment,
  product,
  salesOrder,
  user,
} from "@/db/schema";

export type MonthPoint = { month: string; label: string; cents: number };

function monthStart(d: Date, offset = 0) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
}

/**
 * Cash received per calendar month (UTC) for the last `months` months,
 * including empty months, oldest first.
 */
export async function revenueByMonth(
  organizationId: string,
  months = 12,
  now = new Date(),
): Promise<MonthPoint[]> {
  const from = monthStart(now, -(months - 1));
  const rows = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${payment.paidAt} at time zone 'UTC'), 'YYYY-MM')`,
      cents: sql<number>`sum(${payment.amountCents})::int`,
    })
    .from(payment)
    .where(and(eq(payment.organizationId, organizationId), gte(payment.paidAt, from)))
    .groupBy(sql`1`);
  const byMonth = new Map(rows.map((r) => [r.month, r.cents]));

  return Array.from({ length: months }, (_, i) => {
    const d = monthStart(now, -(months - 1) + i);
    const key = d.toISOString().slice(0, 7);
    return {
      month: key,
      label: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
      cents: byMonth.get(key) ?? 0,
    };
  });
}

export async function getKpis(organizationId: string, now = new Date()) {
  const thisMonth = monthStart(now);
  const lastMonth = monthStart(now, -1);
  const sameDayLastMonth = new Date(lastMonth.getTime() + (now.getTime() - thisMonth.getTime()));
  // Raw sql`` params aren't mapped through column types, so pass timestamps as text.
  const ts = (d: Date) => sql`${d.toISOString()}::timestamptz`;

  const [[cash], [receivables], statusRows, [lowStock]] = await Promise.all([
    db
      .select({
        thisMonth: sql<number>`coalesce(sum(${payment.amountCents}) filter (where ${payment.paidAt} >= ${ts(thisMonth)}), 0)::int`,
        // Month-to-date vs the same span last month, so early-month numbers compare fairly.
        lastMonthToDate: sql<number>`coalesce(sum(${payment.amountCents}) filter (where ${payment.paidAt} >= ${ts(lastMonth)} and ${payment.paidAt} < ${ts(sameDayLastMonth)}), 0)::int`,
      })
      .from(payment)
      .where(and(eq(payment.organizationId, organizationId), gte(payment.paidAt, lastMonth))),
    db
      .select({
        outstandingCents: sql<number>`coalesce(sum(${invoice.totalCents} - ${invoice.amountPaidCents}), 0)::int`,
        outstandingCount: sql<number>`count(*)::int`,
        overdueCents: sql<number>`coalesce(sum(${invoice.totalCents} - ${invoice.amountPaidCents}) filter (where ${invoice.dueAt} < ${ts(now)}), 0)::int`,
        overdueCount: sql<number>`(count(*) filter (where ${invoice.dueAt} < ${ts(now)}))::int`,
      })
      .from(invoice)
      .where(and(eq(invoice.organizationId, organizationId), eq(invoice.status, "open"))),
    db
      .select({ status: salesOrder.status, count: sql<number>`count(*)::int` })
      .from(salesOrder)
      .where(
        and(eq(salesOrder.organizationId, organizationId), gte(salesOrder.createdAt, thisMonth)),
      )
      .groupBy(salesOrder.status),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(product)
      .where(
        and(
          eq(product.organizationId, organizationId),
          isNull(product.archivedAt),
          lte(product.stockQty, product.lowStockThreshold),
        ),
      ),
  ]);

  const ordersThisMonth = Object.fromEntries(statusRows.map((r) => [r.status, r.count])) as Partial<
    Record<"draft" | "confirmed" | "fulfilled" | "cancelled", number>
  >;

  return {
    revenueThisMonthCents: cash.thisMonth,
    revenueLastMonthToDateCents: cash.lastMonthToDate,
    ...receivables,
    ordersThisMonth,
    lowStockCount: lowStock.count,
  };
}

/** Best sellers by revenue over the last `days` days (confirmed or fulfilled orders). */
export async function topProducts(organizationId: string, days = 90, limit = 5, now = new Date()) {
  const since = new Date(now.getTime() - days * 86_400_000);
  return db
    .select({
      productId: orderItem.productId,
      name: sql<string>`max(${orderItem.productName})`,
      units: sql<number>`sum(${orderItem.quantity})::int`,
      cents: sql<number>`sum(${orderItem.lineTotalCents})::int`,
    })
    .from(orderItem)
    .innerJoin(salesOrder, eq(orderItem.orderId, salesOrder.id))
    .where(
      and(
        eq(salesOrder.organizationId, organizationId),
        inArray(salesOrder.status, ["confirmed", "fulfilled"]),
        gte(salesOrder.confirmedAt, since),
      ),
    )
    .groupBy(orderItem.productId)
    .orderBy(desc(sql`4`))
    .limit(limit);
}

/** Customers ranked by cash paid in the last `days` days. */
export async function topCustomers(organizationId: string, days = 90, limit = 5, now = new Date()) {
  const since = new Date(now.getTime() - days * 86_400_000);
  return db
    .select({
      customerId: customer.id,
      name: customer.name,
      cents: sql<number>`sum(${payment.amountCents})::int`,
    })
    .from(payment)
    .innerJoin(invoice, eq(payment.invoiceId, invoice.id))
    .innerJoin(customer, eq(invoice.customerId, customer.id))
    .where(and(eq(payment.organizationId, organizationId), gte(payment.paidAt, since)))
    .groupBy(customer.id, customer.name)
    .orderBy(desc(sql`3`))
    .limit(limit);
}

export async function lowStockProducts(organizationId: string, limit = 5) {
  return db
    .select({
      id: product.id,
      name: product.name,
      sku: product.sku,
      stockQty: product.stockQty,
      lowStockThreshold: product.lowStockThreshold,
    })
    .from(product)
    .where(
      and(
        eq(product.organizationId, organizationId),
        isNull(product.archivedAt),
        lte(product.stockQty, product.lowStockThreshold),
      ),
    )
    .orderBy(product.stockQty, product.name)
    .limit(limit);
}

export async function recentActivity(organizationId: string, limit = 8) {
  return db
    .select({
      id: activityLog.id,
      summary: activityLog.summary,
      entityType: activityLog.entityType,
      entityId: activityLog.entityId,
      createdAt: activityLog.createdAt,
      actorName: user.name,
    })
    .from(activityLog)
    .leftJoin(user, eq(activityLog.actorId, user.id))
    .where(eq(activityLog.organizationId, organizationId))
    .orderBy(desc(activityLog.createdAt))
    .limit(limit);
}
