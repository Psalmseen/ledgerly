import "server-only";
import { and, asc, count, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { bill, product, purchaseItem, purchaseOrder, supplier } from "@/db/schema";
import { likePattern, type ListParams } from "@/lib/list-params";
import type { purchaseSortable } from "./schemas";

type Params = ListParams & {
  sort: { key: (typeof purchaseSortable)[number]; desc: boolean };
  filter: string;
};

const sortColumns = {
  number: purchaseOrder.number,
  createdAt: purchaseOrder.createdAt,
  total: purchaseOrder.totalCents,
};

export async function listPurchases(organizationId: string, params: Params) {
  const filters: (SQL | undefined)[] = [eq(purchaseOrder.organizationId, organizationId)];
  if (params.filter === "ordered" || params.filter === "received" || params.filter === "cancelled")
    filters.push(eq(purchaseOrder.status, params.filter));
  if (params.q) {
    const digits = params.q.replace(/^\D+/, "");
    filters.push(
      or(
        ilike(supplier.name, likePattern(params.q)),
        /^\d{1,9}$/.test(digits) ? eq(purchaseOrder.number, Number(digits)) : undefined,
      ),
    );
  }
  const where = and(...filters);
  const column = sortColumns[params.sort.key];
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: purchaseOrder.id,
        number: purchaseOrder.number,
        status: purchaseOrder.status,
        totalCents: purchaseOrder.totalCents,
        expectedAt: purchaseOrder.expectedAt,
        createdAt: purchaseOrder.createdAt,
        supplierName: supplier.name,
      })
      .from(purchaseOrder)
      .innerJoin(supplier, eq(purchaseOrder.supplierId, supplier.id))
      .where(where)
      .orderBy(params.sort.desc ? desc(column) : asc(column), asc(purchaseOrder.id))
      .limit(params.pageSize)
      .offset(params.offset),
    db
      .select({ total: count() })
      .from(purchaseOrder)
      .innerJoin(supplier, eq(purchaseOrder.supplierId, supplier.id))
      .where(where),
  ]);
  return { rows, total };
}

export async function getPurchase(organizationId: string, id: string) {
  const [row] = await db
    .select({ po: purchaseOrder, supplier: { id: supplier.id, name: supplier.name } })
    .from(purchaseOrder)
    .innerJoin(supplier, eq(purchaseOrder.supplierId, supplier.id))
    .where(and(eq(purchaseOrder.organizationId, organizationId), eq(purchaseOrder.id, id)))
    .limit(1);
  if (!row) return null;
  const [items, [linkedBill]] = await Promise.all([
    db
      .select()
      .from(purchaseItem)
      .where(eq(purchaseItem.purchaseOrderId, id))
      .orderBy(asc(purchaseItem.productName)),
    db
      .select({ id: bill.id, status: bill.status, dueAt: bill.dueAt })
      .from(bill)
      .where(eq(bill.purchaseOrderId, id))
      .limit(1),
  ]);
  return { ...row.po, supplier: row.supplier, items, bill: linkedBill ?? null };
}

export async function getPurchaseFormOptions(organizationId: string) {
  const [suppliers, products] = await Promise.all([
    db
      .select({ id: supplier.id, name: supplier.name })
      .from(supplier)
      .where(and(eq(supplier.organizationId, organizationId), isNull(supplier.archivedAt)))
      .orderBy(asc(supplier.name))
      .limit(500),
    db
      .select({
        id: product.id,
        name: product.name,
        sku: product.sku,
        costCents: product.costCents,
        stockQty: product.stockQty,
        lowStockThreshold: product.lowStockThreshold,
      })
      .from(product)
      .where(and(eq(product.organizationId, organizationId), isNull(product.archivedAt)))
      .orderBy(asc(product.name))
      .limit(500),
  ]);
  return { suppliers, products };
}
