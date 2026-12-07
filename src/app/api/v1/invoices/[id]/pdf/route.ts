import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { invoice, member, organization } from "@/db/schema";
import { renderInvoicePdf } from "@/features/invoices/pdf";
import { getInvoice } from "@/features/invoices/queries";
import { getOrgSettings } from "@/features/settings/queries";
import { auth } from "@/lib/auth";
import { formatInvoiceNumber } from "@/lib/documents";

const error = (status: number, message: string) =>
  Response.json(
    { error: { code: status === 401 ? "unauthorized" : "not_found", message } },
    { status },
  );

/** GET /api/v1/invoices/:id/pdf — the invoice as a PDF, for members of its organization. */
export async function GET(_req: Request, { params }: RouteContext<"/api/v1/invoices/[id]/pdf">) {
  const { id } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return error(401, "Sign in to download invoices.");

  // Find the invoice's org, then require membership; outsiders get the same 404.
  const [row] = await db
    .select({ orgId: invoice.organizationId, orgName: organization.name })
    .from(invoice)
    .innerJoin(organization, eq(invoice.organizationId, organization.id))
    .innerJoin(
      member,
      and(eq(member.organizationId, invoice.organizationId), eq(member.userId, session.user.id)),
    )
    .where(eq(invoice.id, id))
    .limit(1);
  if (!row) return error(404, "Invoice not found.");

  const [inv, settings] = await Promise.all([getInvoice(row.orgId, id), getOrgSettings(row.orgId)]);
  if (!inv) return error(404, "Invoice not found.");

  const pdf = await renderInvoicePdf(inv, {
    orgName: row.orgName,
    currency: settings.currency,
    prefix: settings.invoicePrefix,
  });
  const filename = `${formatInvoiceNumber(inv.number, settings.invoicePrefix)}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
