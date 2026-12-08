"use server";

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { customer, invoice, orderItem, product, salesOrder, stockMovement } from "@/db/schema";
import { getOrgSettings } from "@/features/settings/queries";
import { logActivity } from "@/lib/activity";
import { nextNumber } from "@/lib/counters";
import type { Tx } from "@/lib/db-types";
import { formatOrderNumber, orderTotals } from "@/lib/documents";
import { ActionError, orgAction, type OrgContext } from "@/lib/safe-action";
import { createOrderSchema, orderIdSchema } from "./schemas";

function revalidate(slug: string, orderId?: string) {
  revalidatePath(`/${slug}/orders`);
  revalidatePath(`/${slug}/products`);
  if (orderId) revalidatePath(`/${slug}/orders/${orderId}`);
}

async function lockOrder(tx: Tx, ctx: OrgContext, orderId: string) {
  const [order] = await tx
    .select()
    .from(salesOrder)
    .where(and(eq(salesOrder.id, orderId), eq(salesOrder.organizationId, ctx.org.id)))
    .for("update");
  if (!order) throw new ActionError("Order not found.", "not_found");
  return order;
}

export const createOrder = orgAction(
  { schema: createOrderSchema, permission: { order: ["create"] } },
  async (input, ctx) => {
    const id = await db.transaction(async (tx) => {
      const [buyer] = await tx
        .select({ id: customer.id, name: customer.name })
        .from(customer)
        .where(
          and(
            eq(customer.id, input.customerId),
            eq(customer.organizationId, ctx.org.id),
            isNull(customer.archivedAt),
          ),
        );
      if (!buyer) throw new ActionError("That customer doesn't exist or is archived.");

      const ids = input.lines.map((l) => l.productId);
      const products = await tx
        .select({
          id: product.id,
          name: product.name,
          sku: product.sku,
          priceCents: product.priceCents,
        })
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
          unitPriceCents: p.priceCents,
          lineTotalCents: p.priceCents * l.quantity,
        };
      });
      const { taxRateBps } = await getOrgSettings(ctx.org.id, tx);
      const totals = orderTotals(lines, taxRateBps);
      const number = await nextNumber(tx, ctx.org.id, "order");

      const [order] = await tx
        .insert(salesOrder)
        .values({
          organizationId: ctx.org.id,
          number,
          customerId: buyer.id,
          notes: input.notes,
          taxRateBps,
          createdBy: ctx.user.id,
          ...totals,
        })
        .returning({ id: salesOrder.id });
      await tx.insert(orderItem).values(lines.map((l) => ({ ...l, orderId: order.id })));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "order",
        entityId: order.id,
        action: "created",
        summary: `Created order ${formatOrderNumber(number)} for ${buyer.name}`,
      });
      return order.id;
    });
    revalidate(ctx.org.slug);
    return { id };
  },
);

/**
 * Confirms a draft order and takes its items out of stock. Product rows are
 * locked in a fixed order (by id) so two confirmations can't deadlock or
 * oversell; any shortage aborts the whole order.
 */
export const confirmOrder = orgAction(
  { schema: orderIdSchema, permission: { order: ["update"] } },
  async ({ orderId }, ctx) => {
    await db.transaction(async (tx) => {
      const order = await lockOrder(tx, ctx, orderId);
      if (order.status !== "draft") throw new ActionError("Only draft orders can be confirmed.");

      const items = await tx.select().from(orderItem).where(eq(orderItem.orderId, orderId));
      const stock = await tx
        .select({
          id: product.id,
          stockQty: product.stockQty,
          name: product.name,
          costCents: product.costCents,
        })
        .from(product)
        .where(
          inArray(
            product.id,
            items.map((i) => i.productId),
          ),
        )
        .orderBy(asc(product.id))
        .for("update");
      const stockById = new Map(stock.map((p) => [p.id, p]));

      const short = items.filter((i) => (stockById.get(i.productId)?.stockQty ?? 0) < i.quantity);
      if (short.length) {
        const list = short
          .map(
            (i) =>
              `${i.productName} (need ${i.quantity}, have ${stockById.get(i.productId)?.stockQty ?? 0})`,
          )
          .join(", ");
        throw new ActionError(`Not enough stock: ${list}.`);
      }

      for (const item of items) {
        await tx
          .update(product)
          .set({ stockQty: sql`${product.stockQty} - ${item.quantity}` })
          .where(eq(product.id, item.productId));
        // Freeze the cost at the moment stock leaves, for cost of goods sold.
        await tx
          .update(orderItem)
          .set({ unitCostCents: stockById.get(item.productId)!.costCents })
          .where(eq(orderItem.id, item.id));
      }
      await tx.insert(stockMovement).values(
        items.map((i) => ({
          organizationId: ctx.org.id,
          productId: i.productId,
          qtyDelta: -i.quantity,
          reason: "sale" as const,
          orderId,
          note: `Order ${formatOrderNumber(order.number)}`,
          createdBy: ctx.user.id,
        })),
      );
      await tx
        .update(salesOrder)
        .set({ status: "confirmed", confirmedAt: new Date() })
        .where(eq(salesOrder.id, orderId));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "order",
        entityId: orderId,
        action: "confirmed",
        summary: `Confirmed order ${formatOrderNumber(order.number)}`,
      });
    });
    revalidate(ctx.org.slug, orderId);
  },
);

export const fulfilOrder = orgAction(
  { schema: orderIdSchema, permission: { order: ["update"] } },
  async ({ orderId }, ctx) => {
    await db.transaction(async (tx) => {
      const order = await lockOrder(tx, ctx, orderId);
      if (order.status !== "confirmed")
        throw new ActionError("Only confirmed orders can be fulfilled.");
      await tx
        .update(salesOrder)
        .set({ status: "fulfilled", fulfilledAt: new Date() })
        .where(eq(salesOrder.id, orderId));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "order",
        entityId: orderId,
        action: "fulfilled",
        summary: `Fulfilled order ${formatOrderNumber(order.number)}`,
      });
    });
    revalidate(ctx.org.slug, orderId);
  },
);

/** Cancels a draft or confirmed order; confirmed orders put their stock back. */
export const cancelOrder = orgAction(
  { schema: orderIdSchema, permission: { order: ["cancel"] } },
  async ({ orderId }, ctx) => {
    await db.transaction(async (tx) => {
      const order = await lockOrder(tx, ctx, orderId);
      if (order.status === "cancelled") throw new ActionError("This order is already cancelled.");
      if (order.status === "fulfilled")
        throw new ActionError("Fulfilled orders can't be cancelled.");

      const [live] = await tx
        .select({ id: invoice.id })
        .from(invoice)
        .where(and(eq(invoice.orderId, orderId), sql`${invoice.status} <> 'void'`));
      if (live) throw new ActionError("Void this order's invoice before cancelling it.");

      if (order.status === "confirmed") {
        const items = await tx
          .select()
          .from(orderItem)
          .where(eq(orderItem.orderId, orderId))
          .orderBy(asc(orderItem.productId));
        for (const item of items) {
          await tx
            .update(product)
            .set({ stockQty: sql`${product.stockQty} + ${item.quantity}` })
            .where(eq(product.id, item.productId));
        }
        await tx.insert(stockMovement).values(
          items.map((i) => ({
            organizationId: ctx.org.id,
            productId: i.productId,
            qtyDelta: i.quantity,
            reason: "cancellation" as const,
            orderId,
            note: `Order ${formatOrderNumber(order.number)} cancelled`,
            createdBy: ctx.user.id,
          })),
        );
      }
      await tx
        .update(salesOrder)
        .set({ status: "cancelled", cancelledAt: new Date() })
        .where(eq(salesOrder.id, orderId));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "order",
        entityId: orderId,
        action: "cancelled",
        summary: `Cancelled order ${formatOrderNumber(order.number)}${order.status === "confirmed" ? " and returned its stock" : ""}`,
      });
    });
    revalidate(ctx.org.slug, orderId);
  },
);
