"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { supplier } from "@/db/schema";
import { diffRecords, logActivity } from "@/lib/activity";
import { ActionError, orgAction } from "@/lib/safe-action";
import { supplierSchema } from "./schemas";

async function assertNameFree(orgId: string, name: string, exceptId?: string) {
  const [dupe] = await db
    .select({ id: supplier.id })
    .from(supplier)
    .where(
      and(eq(supplier.organizationId, orgId), sql`lower(${supplier.name}) = ${name.toLowerCase()}`),
    )
    .limit(1);
  if (dupe && dupe.id !== exceptId)
    throw new ActionError("A supplier with this name already exists.");
}

export const createSupplier = orgAction(
  { schema: supplierSchema, permission: { supplier: ["create"] } },
  async (input, ctx) => {
    await assertNameFree(ctx.org.id, input.name);
    const id = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(supplier)
        .values({ organizationId: ctx.org.id, ...input })
        .returning({ id: supplier.id });
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "supplier",
        entityId: created.id,
        action: "created",
        summary: `Added supplier ${input.name}`,
      });
      return created.id;
    });
    revalidatePath(`/${ctx.org.slug}/suppliers`);
    return { id };
  },
);

export const updateSupplier = orgAction(
  {
    schema: supplierSchema.extend({ id: z.string().min(1) }),
    permission: { supplier: ["update"] },
  },
  async ({ id, ...input }, ctx) => {
    await assertNameFree(ctx.org.id, input.name, id);
    await db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(supplier)
        .where(and(eq(supplier.id, id), eq(supplier.organizationId, ctx.org.id)))
        .for("update");
      if (!before) throw new ActionError("Supplier not found.", "not_found");
      const diff = diffRecords(before, input, ["name", "contactName", "email", "phone", "notes"]);
      if (!Object.keys(diff).length) return;
      await tx.update(supplier).set(input).where(eq(supplier.id, id));
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "supplier",
        entityId: id,
        action: "updated",
        summary: `Updated supplier ${input.name}`,
        diff,
      });
    });
    revalidatePath(`/${ctx.org.slug}/suppliers`);
    revalidatePath(`/${ctx.org.slug}/suppliers/${id}`);
    return { id };
  },
);

export const setSupplierArchived = orgAction(
  {
    schema: z.object({ id: z.string().min(1), archived: z.boolean() }),
    permission: { supplier: ["archive"] },
  },
  async ({ id, archived }, ctx) => {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(supplier)
        .set({ archivedAt: archived ? new Date() : null })
        .where(and(eq(supplier.id, id), eq(supplier.organizationId, ctx.org.id)))
        .returning({ name: supplier.name });
      if (!row) throw new ActionError("Supplier not found.", "not_found");
      await logActivity(tx, {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        entityType: "supplier",
        entityId: id,
        action: archived ? "archived" : "restored",
        summary: `${archived ? "Archived" : "Restored"} supplier ${row.name}`,
      });
    });
    revalidatePath(`/${ctx.org.slug}/suppliers`);
    revalidatePath(`/${ctx.org.slug}/suppliers/${id}`);
  },
);
