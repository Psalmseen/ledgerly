import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { organizationSettings } from "@/db/schema";
import type { Executor } from "@/lib/db-types";

export type OrgSettings = {
  currency: string;
  taxRateBps: number;
  invoicePrefix: string;
  paymentTermsDays: number;
};

export const DEFAULT_SETTINGS: OrgSettings = {
  currency: "USD",
  taxRateBps: 0,
  invoicePrefix: "INV-",
  paymentTermsDays: 14,
};

export async function getOrgSettings(
  organizationId: string,
  executor: Executor = db,
): Promise<OrgSettings> {
  const [row] = await executor
    .select({
      currency: organizationSettings.currency,
      taxRateBps: organizationSettings.taxRateBps,
      invoicePrefix: organizationSettings.invoicePrefix,
      paymentTermsDays: organizationSettings.paymentTermsDays,
    })
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, organizationId))
    .limit(1);
  return row ?? DEFAULT_SETTINGS;
}
