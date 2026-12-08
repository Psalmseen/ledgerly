"use server";

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { bill, product, purchaseItem, purchaseOrder, stockMovement, supplier } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { nextNumber } from "@/lib/counters";
import type { Tx } from "@/lib/db-types";
import { formatPurchaseNumber } from "@/lib/documents";
import { ActionError, orgAction, type OrgContext } from "@/lib/safe-action";
import { averageCost } from "./cost";
import { createPurchaseSchema, purchaseIdSchema, SUPPLIER_TERMS_DAYS } from "./schemas";

function revalidate(slug: string, id?: string) {
  revalidatePath(`/${slug}/purchases`);
  revalidatePath(`/${slug}/products`);
  revalidatePath(`/${slug}/expenses`);
  if (id) revalidatePath(`/${slug}/purchases/${id}`);
}

async function lockPurchase(tx: Tx, ctx: OrgContext, id: string) {
  const [row] = await tx
    .select()
    .from(purchaseOrder)
    .where(and(eq(purchaseOrder.id, id), eq(purchaseOrder.organizationId, ctx.org.id)))
    .for("update");
  if (!row) throw new ActionError("Purchase order not found.", "not_found");
  return row;
}

export const createPurchase = orgAction(
  { schema: createPurchaseSchema, permission: { purchase: ["create"] } },
  async (input, ctx) => {
    const id = await db.transaction(async (tx) => {
      const [vendor] = await tx
        .select({ id: supplier.id, name: supplier.name })
        .from(supplier)
        .where(
          and(
            eq(supplier.id, input.supplierId),
            eq(supplier.organizationId, ctx.org.id),
            isNull(supplier.archivedAt),
          ),
        );
      if (!vendor) throw new ActionError("That supplier doesn't exist or is archived.");

      const ids = input.lines.map((l) => l.productId);
      const products = await tx
        .select({ id: product.id, name: product.name, sku: product.sku })
        .from(product)
        .where(
          and(
            inArray(product.id, ids),
            eq(product.organizationId, ctx.org.id),
            isNull(product.archivedAt),
          ),
        );
      if (products.length !== ids.length)
        throw new ActionError("One of the products is missing or archived.");
      const byId = new Map(products.map((p) => [p.id, p]));
      const lines = input.lines.map((l) => {
        const p = byId.get(l.productId)!;
        return {
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          quantity: l.quantity,
          unitCostCents: l.unitCost,
          lineTotalCents: l.unitCost * l.quantity,
        };
      });
      const totalCents = lines.reduce((s, l) => s + l.lineTotalCents, 0);
      const number = await nextNumber(tx, ctx.org.id, "purchase");
      const [po] = await tx
        .insert(purchaseOrder)
        .values({
          organizationId: ctx.org.id,
          number,
          supplierId: vendor.id,
          totalCents,
          notes: input.notes,
          expectedAt: input.expectedOn,
          createdBy: ctx.user.id,
        })
        .returning({ id: purchaseOrder.id });
      await tx.insert(purchaseItem).values(lines.map((l) => ({ ...l, purchaseOrderId: po.id })));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "purchase",
        entityId: po.id,
        action: "created",
        summary: `Ordered ${formatPurchaseNumber(number)} from ${vendor.name}`,
      });
      return po.id;
    });
    revalidate(ctx.org.slug);
    return { id };
  },
);

/**
 * Receives a purchase order: adds its items to stock (rows locked by id, as
 * with sales), moves each product's cost to the weighted average, and raises
 * the supplier's bill. All or nothing.
 */
export const receivePurchase = orgAction(
  { schema: purchaseIdSchema, permission: { purchase: ["receive"] } },
  async ({ purchaseId }, ctx) => {
    const billId = await db.transaction(async (tx) => {
      const po = await lockPurchase(tx, ctx, purchaseId);
      if (po.status !== "ordered")
        throw new ActionError(`This purchase order is already ${po.status}.`);

      const items = await tx
        .select()
        .from(purchaseItem)
        .where(eq(purchaseItem.purchaseOrderId, purchaseId));
      const current = await tx
        .select({ id: product.id, stockQty: product.stockQty, costCents: product.costCents })
        .from(product)
        .where(
          inArray(
            product.id,
            items.map((i) => i.productId),
          ),
        )
        .orderBy(asc(product.id))
        .for("update");
      const byId = new Map(current.map((p) => [p.id, p]));

      for (const item of items) {
        const p = byId.get(item.productId)!;
        await tx
          .update(product)
          .set({
            stockQty: sql`${product.stockQty} + ${item.quantity}`,
            costCents: averageCost(p.stockQty, p.costCents, item.quantity, item.unitCostCents),
          })
          .where(eq(product.id, item.productId));
      }
      const label = formatPurchaseNumber(po.number);
      await tx.insert(stockMovement).values(
        items.map((i) => ({
          organizationId: ctx.org.id,
          productId: i.productId,
          qtyDelta: i.quantity,
          reason: "purchase" as const,
          purchaseOrderId: purchaseId,
          note: `Received ${label}`,
          createdBy: ctx.user.id,
        })),
      );
      const now = new Date();
      await tx
        .update(purchaseOrder)
        .set({ status: "received", receivedAt: now })
        .where(eq(purchaseOrder.id, purchaseId));
      const [created] = await tx
        .insert(bill)
        .values({
          organizationId: ctx.org.id,
          supplierId: po.supplierId,
          purchaseOrderId: purchaseId,
          category: "inventory",
          description: `Stock from ${label}`,
          amountCents: po.totalCents,
          incurredAt: now,
          dueAt: new Date(now.getTime() + SUPPLIER_TERMS_DAYS * 86_400_000),
          createdBy: ctx.user.id,
        })
        .returning({ id: bill.id });
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "purchase",
        entityId: purchaseId,
        action: "received",
        summary: `Received ${label} into stock`,
      });
      return created.id;
    });
    revalidate(ctx.org.slug, purchaseId);
    return { billId };
  },
);

export const cancelPurchase = orgAction(
  { schema: purchaseIdSchema, permission: { purchase: ["cancel"] } },
  async ({ purchaseId }, ctx) => {
    await db.transaction(async (tx) => {
      const po = await lockPurchase(tx, ctx, purchaseId);
      if (po.status !== "ordered")
        throw new ActionError("Only purchase orders that haven't arrived can be cancelled.");
      await tx
        .update(purchaseOrder)
        .set({ status: "cancelled", cancelledAt: new Date() })
        .where(eq(purchaseOrder.id, purchaseId));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "purchase",
        entityId: purchaseId,
        action: "cancelled",
        summary: `Cancelled ${formatPurchaseNumber(po.number)}`,
      });
    });
    revalidate(ctx.org.slug, purchaseId);
  },
);
