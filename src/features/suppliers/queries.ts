import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "@/db";
import { bill, purchaseOrder, supplier } from "@/db/schema";
import { likePattern, type ListParams } from "@/lib/list-params";
import type { supplierSortable } from "./schemas";

type Params = ListParams & { sort: { key: (typeof supplierSortable)[number]; desc: boolean } };

const sortColumns = { name: supplier.name, createdAt: supplier.createdAt };

export async function listSuppliers(organizationId: string, params: Params) {
  const filters: (SQL | undefined)[] = [eq(supplier.organizationId, organizationId)];
  if (params.status === "active") filters.push(isNull(supplier.archivedAt));
  if (params.status === "archived") filters.push(isNotNull(supplier.archivedAt));
  if (params.q) {
    const p = likePattern(params.q);
    filters.push(
      or(ilike(supplier.name, p), ilike(supplier.contactName, p), ilike(supplier.email, p)),
    );
  }
  const where = and(...filters);
  const column = sortColumns[params.sort.key];
  // What we still owe each supplier, from unpaid bills.
  const owed = db
    .select({
      supplierId: bill.supplierId,
      owedCents: sql<number>`sum(${bill.amountCents})::int`.as("owed_cents"),
    })
    .from(bill)
    .where(and(eq(bill.organizationId, organizationId), eq(bill.status, "unpaid")))
    .groupBy(bill.supplierId)
    .as("owed");

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: supplier.id,
        name: supplier.name,
        contactName: supplier.contactName,
        email: supplier.email,
        phone: supplier.phone,
        archivedAt: supplier.archivedAt,
        createdAt: supplier.createdAt,
        owedCents: sql<number>`coalesce(${owed.owedCents}, 0)`,
      })
      .from(supplier)
      .leftJoin(owed, eq(owed.supplierId, supplier.id))
      .where(where)
      .orderBy(params.sort.desc ? desc(column) : asc(column), asc(supplier.id))
      .limit(params.pageSize)
      .offset(params.offset),
    db.select({ total: count() }).from(supplier).where(where),
  ]);
  return { rows, total };
}

export async function getSupplier(organizationId: string, id: string) {
  const [row] = await db
    .select()
    .from(supplier)
    .where(and(eq(supplier.organizationId, organizationId), eq(supplier.id, id)))
    .limit(1);
  return row ?? null;
}

export async function listSupplierOptions(organizationId: string) {
  return db
    .select({ id: supplier.id, name: supplier.name })
    .from(supplier)
    .where(and(eq(supplier.organizationId, organizationId), isNull(supplier.archivedAt)))
    .orderBy(asc(supplier.name))
    .limit(500);
}

export async function supplierHistory(organizationId: string, supplierId: string) {
  const [purchases, bills] = await Promise.all([
    db
      .select({
        id: purchaseOrder.id,
        number: purchaseOrder.number,
        status: purchaseOrder.status,
        totalCents: purchaseOrder.totalCents,
        createdAt: purchaseOrder.createdAt,
      })
      .from(purchaseOrder)
      .where(
        and(
          eq(purchaseOrder.organizationId, organizationId),
          eq(purchaseOrder.supplierId, supplierId),
        ),
      )
      .orderBy(desc(purchaseOrder.number))
      .limit(20),
    db
      .select({
        id: bill.id,
        description: bill.description,
        status: bill.status,
        amountCents: bill.amountCents,
        dueAt: bill.dueAt,
        incurredAt: bill.incurredAt,
      })
      .from(bill)
      .where(and(eq(bill.organizationId, organizationId), eq(bill.supplierId, supplierId)))
      .orderBy(desc(bill.incurredAt))
      .limit(20),
  ]);
  return { purchases, bills };
}
