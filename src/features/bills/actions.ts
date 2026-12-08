"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { bill, supplier } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import type { Tx } from "@/lib/db-types";
import { formatMoney } from "@/lib/money";
import { getOrgSettings } from "@/features/settings/queries";
import { ActionError, orgAction, type OrgContext } from "@/lib/safe-action";
import { billIdSchema, createBillSchema, payBillSchema } from "./schemas";

const day = (d: string) => new Date(`${d}T12:00:00Z`);

function revalidate(slug: string, id?: string) {
  revalidatePath(`/${slug}/expenses`);
  revalidatePath(`/${slug}/profit`);
  revalidatePath(`/${slug}`);
  if (id) revalidatePath(`/${slug}/expenses/${id}`);
}

async function lockBill(tx: Tx, ctx: OrgContext, id: string) {
  const [row] = await tx
    .select()
    .from(bill)
    .where(and(eq(bill.id, id), eq(bill.organizationId, ctx.org.id)))
    .for("update");
  if (!row) throw new ActionError("Expense not found.", "not_found");
  return row;
}

export const createBill = orgAction(
  { schema: createBillSchema, permission: { bill: ["create"] } },
  async (input, ctx) => {
    const id = await db.transaction(async (tx) => {
      if (input.supplierId) {
        const [s] = await tx
          .select({ id: supplier.id })
          .from(supplier)
          .where(
            and(
              eq(supplier.id, input.supplierId),
              eq(supplier.organizationId, ctx.org.id),
              isNull(supplier.archivedAt),
            ),
          );
        if (!s) throw new ActionError("That supplier doesn't exist or is archived.");
      }
      const incurredAt = day(input.incurredOn);
      const [created] = await tx
        .insert(bill)
        .values({
          organizationId: ctx.org.id,
          supplierId: input.supplierId,
          category: input.category,
          description: input.description,
          amountCents: input.amount,
          incurredAt,
          dueAt: input.dueOn ? day(input.dueOn) : incurredAt,
          status: input.paid ? "paid" : "unpaid",
          paidAt: input.paid ? incurredAt : null,
          paidMethod: input.paid ? input.method : null,
          reference: input.reference,
          createdBy: ctx.user.id,
        })
        .returning({ id: bill.id });
      const { currency } = await getOrgSettings(ctx.org.id, tx);
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "bill",
        entityId: created.id,
        action: "created",
        summary: `Recorded ${formatMoney(input.amount, currency)} expense: ${input.description}${input.paid ? " (paid)" : ""}`,
      });
      return created.id;
    });
    revalidate(ctx.org.slug);
    return { id };
  },
);

export const payBill = orgAction(
  { schema: payBillSchema, permission: { bill: ["pay"] } },
  async ({ billId, paidOn, method, reference }, ctx) => {
    await db.transaction(async (tx) => {
      const b = await lockBill(tx, ctx, billId);
      if (b.status !== "unpaid") throw new ActionError(`This expense is already ${b.status}.`);
      const paidAt = day(paidOn);
      if (paidAt < new Date(b.incurredAt.toISOString().slice(0, 10) + "T00:00:00Z"))
        throw new ActionError("Payment date can't be before the expense date.");
      await tx
        .update(bill)
        .set({ status: "paid", paidAt, paidMethod: method, reference: reference ?? b.reference })
        .where(eq(bill.id, billId));
      const { currency } = await getOrgSettings(ctx.org.id, tx);
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "bill",
        entityId: billId,
        action: "paid",
        summary: `Paid ${formatMoney(b.amountCents, currency)} for ${b.description}`,
      });
    });
    revalidate(ctx.org.slug, billId);
  },
);

export const voidBill = orgAction(
  { schema: billIdSchema, permission: { bill: ["void"] } },
  async ({ billId }, ctx) => {
    await db.transaction(async (tx) => {
      const b = await lockBill(tx, ctx, billId);
      if (b.status !== "unpaid") throw new ActionError("Only unpaid expenses can be voided.");
      if (b.purchaseOrderId)
        throw new ActionError("This bill is for stock already received; pay it instead.");
      await tx
        .update(bill)
        .set({ status: "void", voidedAt: new Date() })
        .where(eq(bill.id, billId));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "bill",
        entityId: billId,
        action: "voided",
        summary: `Voided expense: ${b.description}`,
      });
    });
    revalidate(ctx.org.slug, billId);
  },
);
