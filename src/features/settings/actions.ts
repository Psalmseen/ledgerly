"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { organization, organizationSettings } from "@/db/schema";
import { diffRecords, logActivity } from "@/lib/activity";
import { orgAction } from "@/lib/safe-action";
import { getOrgSettings } from "./queries";
import { settingsSchema } from "./schemas";

export const updateSettings = orgAction(
  { schema: settingsSchema, permission: { settings: ["update"] } },
  async ({ name, currency, taxRate, invoicePrefix, paymentTermsDays }, ctx) => {
    await db.transaction(async (tx) => {
      const before = { ...(await getOrgSettings(ctx.org.id, tx)), name: ctx.org.name };
      const next = { currency, taxRateBps: taxRate, invoicePrefix, paymentTermsDays };
      await tx
        .insert(organizationSettings)
        .values({ organizationId: ctx.org.id, ...next })
        .onConflictDoUpdate({ target: organizationSettings.organizationId, set: next });
      if (name !== ctx.org.name) {
        await tx.update(organization).set({ name }).where(eq(organization.id, ctx.org.id));
      }
      const diff = diffRecords(before, { ...next, name }, [
        "name",
        "currency",
        "taxRateBps",
        "invoicePrefix",
        "paymentTermsDays",
      ]);
      if (Object.keys(diff).length) {
        await logActivity(tx, {
          organizationId: ctx.org.id,
          actorId: ctx.user.id,
          entityType: "settings",
          entityId: ctx.org.id,
          action: "updated",
          summary: "Updated business settings",
          diff,
        });
      }
    });
    revalidatePath(`/${ctx.org.slug}`, "layout");
  },
);
