import { voidInvoice } from "@/features/invoices/actions";
import { getInvoice } from "@/features/invoices/queries";
import { apiData, apiMembership, fromAction } from "@/lib/api";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/invoices/[id]/void">;

/** POST: void an invoice that has no payments. */
export async function POST(_req: Request, { params }: Ctx) {
  const { orgSlug, id } = await params;
  const result = await voidInvoice(orgSlug, { invoiceId: id });
  if (!result.ok) return fromAction(result);
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  return apiData(await getInvoice(m.membership.org.id, id));
}
