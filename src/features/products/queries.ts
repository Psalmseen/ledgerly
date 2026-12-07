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
  lte,
  or,
  type SQL,
} from "drizzle-orm";
import { db } from "@/db";
import { product, stockMovement, user } from "@/db/schema";
import { likePattern, type ListParams } from "@/lib/list-params";
import type { productSortable } from "./schemas";

type Params = ListParams & {
  sort: { key: (typeof productSortable)[number]; desc: boolean };
  lowStock?: boolean;
};

const sortColumns = {
  name: product.name,
  sku: product.sku,
  price: product.priceCents,
  stock: product.stockQty,
  createdAt: product.createdAt,
};

export async function listProducts(organizationId: string, params: Params) {
  const filters: (SQL | undefined)[] = [eq(product.organizationId, organizationId)];
  if (params.status === "active") filters.push(isNull(product.archivedAt));
  if (params.status === "archived") filters.push(isNotNull(product.archivedAt));
  if (params.lowStock) filters.push(lte(product.stockQty, product.lowStockThreshold));
  if (params.q) {
    const p = likePattern(params.q);
    filters.push(or(ilike(product.name, p), ilike(product.sku, p)));
  }
  const where = and(...filters);
  const column = sortColumns[params.sort.key];

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: product.id,
        sku: product.sku,
        name: product.name,
        priceCents: product.priceCents,
        stockQty: product.stockQty,
        lowStockThreshold: product.lowStockThreshold,
        archivedAt: product.archivedAt,
      })
      .from(product)
      .where(where)
      .orderBy(params.sort.desc ? desc(column) : asc(column), asc(product.id))
      .limit(params.pageSize)
      .offset(params.offset),
    db.select({ total: count() }).from(product).where(where),
  ]);
  return { rows, total };
}

export async function getProduct(organizationId: string, id: string) {
  const [row] = await db
    .select()
    .from(product)
    .where(and(eq(product.organizationId, organizationId), eq(product.id, id)))
    .limit(1);
  return row ?? null;
}

export async function listStockMovements(organizationId: string, productId: string, limit = 25) {
  return db
    .select({
      id: stockMovement.id,
      qtyDelta: stockMovement.qtyDelta,
      reason: stockMovement.reason,
      note: stockMovement.note,
      createdAt: stockMovement.createdAt,
      byName: user.name,
    })
    .from(stockMovement)
    .leftJoin(user, eq(stockMovement.createdBy, user.id))
    .where(
      and(eq(stockMovement.organizationId, organizationId), eq(stockMovement.productId, productId)),
    )
    .orderBy(desc(stockMovement.createdAt), desc(stockMovement.id))
    .limit(limit);
}
