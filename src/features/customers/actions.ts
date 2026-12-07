"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { customer } from "@/db/schema";
import { diffRecords, logActivity } from "@/lib/activity";
import { ActionError, orgAction } from "@/lib/safe-action";
import { customerSchema } from "./schemas";

function toRow(input: z.output<typeof customerSchema>) {
  const { line1, city, state, postalCode, country, ...rest } = input;
  const address = { line1, city, state, postalCode, country };
  const hasAddress = Object.values(address).some(Boolean);
  return { ...rest, address: hasAddress ? (address as Record<string, string>) : null };
}

async function assertEmailFree(orgId: string, email: string | null, exceptId?: string) {
  if (!email) return;
  const [dupe] = await db
    .select({ id: customer.id })
    .from(customer)
    .where(and(eq(customer.organizationId, orgId), sql`lower(${customer.email}) = ${email}`))
    .limit(1);
  if (dupe && dupe.id !== exceptId)
    throw new ActionError("A customer with this email already exists.");
}

export const createCustomer = orgAction(
  { schema: customerSchema, permission: { customer: ["create"] } },
  async (input, ctx) => {
    await assertEmailFree(ctx.org.id, input.email);
    const row = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(customer)
        .values({ organizationId: ctx.org.id, ...toRow(input) })
        .returning({ id: customer.id, name: customer.name });
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "customer",
        entityId: created.id,
        action: "created",
        summary: `Added customer ${created.name}`,
      });
      return created;
    });
    revalidatePath(`/${ctx.org.slug}/customers`);
    return { id: row.id };
  },
);

export const updateCustomer = orgAction(
  {
    schema: customerSchema.extend({ id: z.string().min(1) }),
    permission: { customer: ["update"] },
  },
  async ({ id, ...input }, ctx) => {
    await assertEmailFree(ctx.org.id, input.email, id);
    await db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(customer)
        .where(and(eq(customer.id, id), eq(customer.organizationId, ctx.org.id)))
        .for("update");
      if (!before) throw new ActionError("Customer not found.", "not_found");
      const next = toRow(input);
      const diff = diffRecords(before, next, [
        "name",
        "email",
        "phone",
        "company",
        "address",
        "notes",
      ]);
      if (!Object.keys(diff).length) return;
      await tx.update(customer).set(next).where(eq(customer.id, id));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "customer",
        entityId: id,
        action: "updated",
        summary: `Updated customer ${next.name}`,
        diff,
      });
    });
    revalidatePath(`/${ctx.org.slug}/customers`);
    revalidatePath(`/${ctx.org.slug}/customers/${id}`);
    return { id };
  },
);

export const setCustomerArchived = orgAction(
  {
    schema: z.object({ id: z.string().min(1), archived: z.boolean() }),
    permission: { customer: ["archive"] },
  },
  async ({ id, archived }, ctx) => {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(customer)
        .set({ archivedAt: archived ? new Date() : null })
        .where(and(eq(customer.id, id), eq(customer.organizationId, ctx.org.id)))
        .returning({ name: customer.name });
      if (!row) throw new ActionError("Customer not found.", "not_found");
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "customer",
        entityId: id,
        action: archived ? "archived" : "restored",
        summary: `${archived ? "Archived" : "Restored"} customer ${row.name}`,
      });
    });
    revalidatePath(`/${ctx.org.slug}/customers`);
    revalidatePath(`/${ctx.org.slug}/customers/${id}`);
  },
);
