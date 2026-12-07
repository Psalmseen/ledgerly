"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { product, stockMovement } from "@/db/schema";
import { diffRecords, logActivity } from "@/lib/activity";
import { ActionError, orgAction } from "@/lib/safe-action";
import { adjustStockSchema, createProductSchema, productSchema } from "./schemas";

async function assertSkuFree(orgId: string, sku: string, exceptId?: string) {
  const [dupe] = await db
    .select({ id: product.id })
    .from(product)
    .where(and(eq(product.organizationId, orgId), sql`lower(${product.sku}) = lower(${sku})`))
    .limit(1);
  if (dupe && dupe.id !== exceptId)
    throw new ActionError(`SKU ${sku} is already used by another product.`);
}

function revalidate(slug: string, id?: string) {
  revalidatePath(`/${slug}/products`);
  if (id) revalidatePath(`/${slug}/products/${id}`);
}

export const createProduct = orgAction(
  { schema: createProductSchema, permission: { product: ["create"] } },
  async (input, ctx) => {
    await assertSkuFree(ctx.org.id, input.sku);
    const id = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(product)
        .values({
          organizationId: ctx.org.id,
          name: input.name,
          sku: input.sku,
          description: input.description,
          priceCents: input.price,
          costCents: input.cost,
          lowStockThreshold: input.lowStockThreshold,
          stockQty: input.openingStock,
        })
        .returning({ id: product.id });
      if (input.openingStock > 0) {
        await tx.insert(stockMovement).values({
          organizationId: ctx.org.id,
          productId: created.id,
          qtyDelta: input.openingStock,
          reason: "initial",
          createdBy: ctx.user.id,
        });
      }
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "product",
        entityId: created.id,
        action: "created",
        summary: `Added product ${input.name} (${input.sku})`,
      });
      return created.id;
    });
    revalidate(ctx.org.slug);
    return { id };
  },
);

export const updateProduct = orgAction(
  { schema: productSchema.extend({ id: z.string().min(1) }), permission: { product: ["update"] } },
  async ({ id, ...input }, ctx) => {
    await assertSkuFree(ctx.org.id, input.sku, id);
    await db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(product)
        .where(and(eq(product.id, id), eq(product.organizationId, ctx.org.id)))
        .for("update");
      if (!before) throw new ActionError("Product not found.", "not_found");
      const next = {
        name: input.name,
        sku: input.sku,
        description: input.description,
        priceCents: input.price,
        costCents: input.cost,
        lowStockThreshold: input.lowStockThreshold,
      };
      const diff = diffRecords(before, next, Object.keys(next) as (keyof typeof next)[]);
      if (!Object.keys(diff).length) return;
      await tx.update(product).set(next).where(eq(product.id, id));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "product",
        entityId: id,
        action: "updated",
        summary: `Updated product ${next.name}`,
        diff,
      });
    });
    revalidate(ctx.org.slug, id);
    return { id };
  },
);

export const setProductArchived = orgAction(
  {
    schema: z.object({ id: z.string().min(1), archived: z.boolean() }),
    permission: { product: ["archive"] },
  },
  async ({ id, archived }, ctx) => {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(product)
        .set({ archivedAt: archived ? new Date() : null })
        .where(and(eq(product.id, id), eq(product.organizationId, ctx.org.id)))
        .returning({ name: product.name });
      if (!row) throw new ActionError("Product not found.", "not_found");
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "product",
        entityId: id,
        action: archived ? "archived" : "restored",
        summary: `${archived ? "Archived" : "Restored"} product ${row.name}`,
      });
    });
    revalidate(ctx.org.slug, id);
  },
);

/**
 * Records a stock movement and updates the on-hand quantity atomically.
 * The row lock serialises concurrent adjustments; the CHECK constraint is the
 * last line of defence against negative stock.
 */
export const adjustStock = orgAction(
  { schema: adjustStockSchema, permission: { stock: ["adjust"] } },
  async ({ productId, qtyDelta, reason, note }, ctx) => {
    const stockQty = await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ name: product.name, stockQty: product.stockQty })
        .from(product)
        .where(and(eq(product.id, productId), eq(product.organizationId, ctx.org.id)))
        .for("update");
      if (!current) throw new ActionError("Product not found.", "not_found");
      const next = current.stockQty + qtyDelta;
      if (next < 0) {
        throw new ActionError(`Only ${current.stockQty} in stock; can't remove ${-qtyDelta}.`);
      }
      await tx.update(product).set({ stockQty: next }).where(eq(product.id, productId));
      await tx.insert(stockMovement).values({
        organizationId: ctx.org.id,
        productId,
        qtyDelta,
        reason,
        note,
        createdBy: ctx.user.id,
      });
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "product",
        entityId: productId,
        action: "stock_adjusted",
        summary: `Stock ${qtyDelta > 0 ? "+" : ""}${qtyDelta} (${reason}) for ${current.name}`,
        diff: { stockQty: { from: current.stockQty, to: next } },
      });
      return next;
    });
    revalidate(ctx.org.slug, productId);
    return { stockQty };
  },
);
