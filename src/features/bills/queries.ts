import "server-only";
import { and, asc, count, desc, eq, gte, ilike, lt, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { bill, purchaseOrder, supplier } from "@/db/schema";
import { likePattern, type ListParams } from "@/lib/list-params";
import type { billSortable, ExpenseCategory } from "./schemas";

type Params = ListParams & {
  sort: { key: (typeof billSortable)[number]; desc: boolean };
  filter: string;
  category: ExpenseCategory | null;
};

const sortColumns = { incurredAt: bill.incurredAt, dueAt: bill.dueAt, amount: bill.amountCents };

export async function listBills(organizationId: string, params: Params, now = new Date()) {
  const filters: (SQL | undefined)[] = [eq(bill.organizationId, organizationId)];
  if (params.filter === "unpaid") filters.push(eq(bill.status, "unpaid"));
  if (params.filter === "overdue") filters.push(eq(bill.status, "unpaid"), lt(bill.dueAt, now));
  if (params.filter === "paid") filters.push(eq(bill.status, "paid"));
  if (params.filter === "void") filters.push(eq(bill.status, "void"));
  if (params.category) filters.push(eq(bill.category, params.category));
  if (params.q) {
    const p = likePattern(params.q);
    filters.push(or(ilike(bill.description, p), ilike(supplier.name, p)));
  }
  const where = and(...filters);
  const column = sortColumns[params.sort.key];
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: bill.id,
        description: bill.description,
        category: bill.category,
        amountCents: bill.amountCents,
        status: bill.status,
        incurredAt: bill.incurredAt,
        dueAt: bill.dueAt,
        paidAt: bill.paidAt,
        supplierName: supplier.name,
      })
      .from(bill)
      .leftJoin(supplier, eq(bill.supplierId, supplier.id))
      .where(where)
      .orderBy(params.sort.desc ? desc(column) : asc(column), desc(bill.createdAt))
      .limit(params.pageSize)
      .offset(params.offset),
    db
      .select({ total: count() })
      .from(bill)
      .leftJoin(supplier, eq(bill.supplierId, supplier.id))
      .where(where),
  ]);
  return { rows, total };
}

export async function getBill(organizationId: string, id: string) {
  const [row] = await db
    .select({
      bill,
      supplier: { id: supplier.id, name: supplier.name },
      purchase: { id: purchaseOrder.id, number: purchaseOrder.number },
    })
    .from(bill)
    .leftJoin(supplier, eq(bill.supplierId, supplier.id))
    .leftJoin(purchaseOrder, eq(bill.purchaseOrderId, purchaseOrder.id))
    .where(and(eq(bill.organizationId, organizationId), eq(bill.id, id)))
    .limit(1);
  if (!row) return null;
  return {
    ...row.bill,
    supplier: row.supplier?.id ? row.supplier : null,
    purchase: row.purchase?.id ? row.purchase : null,
  };
}

/** What the business owes suppliers right now, and how much of it is late. */
export async function getPayables(organizationId: string, now = new Date()) {
  const nowIso = sql`${now.toISOString()}::timestamptz`;
  const [row] = await db
    .select({
      owedCents: sql<number>`coalesce(sum(${bill.amountCents}), 0)::int`,
      owedCount: sql<number>`count(*)::int`,
      overdueCents: sql<number>`coalesce(sum(${bill.amountCents}) filter (where ${bill.dueAt} < ${nowIso}), 0)::int`,
      overdueCount: sql<number>`(count(*) filter (where ${bill.dueAt} < ${nowIso}))::int`,
      dueSoonCents: sql<number>`coalesce(sum(${bill.amountCents}) filter (where ${bill.dueAt} >= ${nowIso} and ${bill.dueAt} < ${nowIso} + interval '7 days'), 0)::int`,
    })
    .from(bill)
    .where(and(eq(bill.organizationId, organizationId), eq(bill.status, "unpaid")));
  return row;
}

/** Bills paid (cash out) since a date, for the cash view. */
export async function cashOutSince(organizationId: string, since: Date) {
  const [row] = await db
    .select({ cents: sql<number>`coalesce(sum(${bill.amountCents}), 0)::int` })
    .from(bill)
    .where(
      and(
        eq(bill.organizationId, organizationId),
        eq(bill.status, "paid"),
        gte(bill.paidAt, since),
      ),
    );
  return row.cents;
}
