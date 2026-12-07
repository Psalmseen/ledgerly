"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { invoice, payment, salesOrder } from "@/db/schema";
import { getOrgSettings } from "@/features/settings/queries";
import { logActivity } from "@/lib/activity";
import { nextNumber } from "@/lib/counters";
import type { Tx } from "@/lib/db-types";
import { formatInvoiceNumber, formatOrderNumber } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { ActionError, orgAction, type OrgContext } from "@/lib/safe-action";
import { fromOrderSchema, invoiceIdSchema, recordPaymentSchema } from "./schemas";

const DAY_MS = 24 * 60 * 60 * 1000;

function revalidate(slug: string, invoiceId?: string, orderId?: string) {
  revalidatePath(`/${slug}/invoices`);
  if (invoiceId) revalidatePath(`/${slug}/invoices/${invoiceId}`);
  if (orderId) revalidatePath(`/${slug}/orders/${orderId}`);
}

async function lockInvoice(tx: Tx, ctx: OrgContext, invoiceId: string) {
  const [row] = await tx
    .select()
    .from(invoice)
    .where(and(eq(invoice.id, invoiceId), eq(invoice.organizationId, ctx.org.id)))
    .for("update");
  if (!row) throw new ActionError("Invoice not found.", "not_found");
  return row;
}

export const createInvoiceFromOrder = orgAction(
  { schema: fromOrderSchema, permission: { invoice: ["create"] } },
  async ({ orderId }, ctx) => {
    const id = await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(salesOrder)
        .where(and(eq(salesOrder.id, orderId), eq(salesOrder.organizationId, ctx.org.id)))
        .for("update");
      if (!order) throw new ActionError("Order not found.", "not_found");
      if (order.status !== "confirmed" && order.status !== "fulfilled") {
        throw new ActionError("Confirm the order before invoicing it.");
      }
      const [existing] = await tx
        .select({ id: invoice.id })
        .from(invoice)
        .where(and(eq(invoice.orderId, orderId), sql`${invoice.status} <> 'void'`));
      if (existing) throw new ActionError("This order already has an invoice.");

      const settings = await getOrgSettings(ctx.org.id, tx);
      const number = await nextNumber(tx, ctx.org.id, "invoice");
      const issuedAt = new Date();
      const [created] = await tx
        .insert(invoice)
        .values({
          organizationId: ctx.org.id,
          number,
          orderId,
          customerId: order.customerId,
          issuedAt,
          dueAt: new Date(issuedAt.getTime() + settings.paymentTermsDays * DAY_MS),
          subtotalCents: order.subtotalCents,
          taxCents: order.taxCents,
          totalCents: order.totalCents,
        })
        .returning({ id: invoice.id });
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "invoice",
        entityId: created.id,
        action: "created",
        summary: `Issued invoice ${formatInvoiceNumber(number, settings.invoicePrefix)} for order ${formatOrderNumber(order.number)}`,
      });
      return created.id;
    });
    revalidate(ctx.org.slug, undefined, orderId);
    return { id };
  },
);

/** Records a payment; the invoice flips to paid when the balance reaches zero. */
export const recordPayment = orgAction(
  { schema: recordPaymentSchema, permission: { payment: ["create"] } },
  async ({ invoiceId, amount, method, paidOn, reference }, ctx) => {
    const result = await db.transaction(async (tx) => {
      const inv = await lockInvoice(tx, ctx, invoiceId);
      const { invoicePrefix, currency } = await getOrgSettings(ctx.org.id, tx);
      if (inv.status !== "open")
        throw new ActionError(`This invoice is ${inv.status}; it can't take payments.`);
      const balance = inv.totalCents - inv.amountPaidCents;
      if (amount > balance) {
        throw new ActionError(`That's more than the ${formatMoney(balance, currency)} still owed.`);
      }
      const amountPaidCents = inv.amountPaidCents + amount;
      const status = amountPaidCents === inv.totalCents ? ("paid" as const) : ("open" as const);

      await tx.insert(payment).values({
        organizationId: ctx.org.id,
        invoiceId,
        amountCents: amount,
        method,
        paidAt: new Date(`${paidOn}T12:00:00Z`),
        reference,
        createdBy: ctx.user.id,
      });
      await tx.update(invoice).set({ amountPaidCents, status }).where(eq(invoice.id, invoiceId));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "payment",
        entityId: invoiceId,
        action: "recorded",
        summary: `Recorded ${formatMoney(amount, currency)} on ${formatInvoiceNumber(inv.number, invoicePrefix)}${status === "paid" ? " (paid in full)" : ""}`,
      });
      return { status, balanceCents: inv.totalCents - amountPaidCents };
    });
    revalidate(ctx.org.slug, invoiceId);
    return result;
  },
);

export const voidInvoice = orgAction(
  { schema: invoiceIdSchema, permission: { invoice: ["void"] } },
  async ({ invoiceId }, ctx) => {
    const orderId = await db.transaction(async (tx) => {
      const inv = await lockInvoice(tx, ctx, invoiceId);
      if (inv.status !== "open") throw new ActionError(`A ${inv.status} invoice can't be voided.`);
      if (inv.amountPaidCents > 0) throw new ActionError("Invoices with payments can't be voided.");
      await tx
        .update(invoice)
        .set({ status: "void", voidedAt: new Date() })
        .where(eq(invoice.id, invoiceId));
      const { invoicePrefix } = await getOrgSettings(ctx.org.id, tx);
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "invoice",
        entityId: invoiceId,
        action: "voided",
        summary: `Voided invoice ${formatInvoiceNumber(inv.number, invoicePrefix)}`,
      });
      return inv.orderId;
    });
    revalidate(ctx.org.slug, invoiceId, orderId);
  },
);
