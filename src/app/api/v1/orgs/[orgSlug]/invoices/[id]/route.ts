import { getInvoice } from "@/features/invoices/queries";
import { apiData, apiError, apiMembership } from "@/lib/api";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/invoices/[id]">;

/** GET: one invoice with its lines and payments. The PDF is at /api/v1/invoices/:id/pdf. */
export async function GET(_req: Request, { params }: Ctx) {
  const { orgSlug, id } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const row = await getInvoice(m.membership.org.id, id);
  return row ? apiData(row) : apiError("not_found", "Invoice not found.");
}
