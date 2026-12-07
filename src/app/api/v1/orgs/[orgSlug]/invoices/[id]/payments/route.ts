import { recordPayment } from "@/features/invoices/actions";
import { getInvoice } from "@/features/invoices/queries";
import { apiData, apiMembership, fromAction, readJson } from "@/lib/api";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/invoices/[id]/payments">;

/** POST: record a payment. Body: { amount, method, paidOn: "YYYY-MM-DD", reference? }. */
export async function POST(req: Request, { params }: Ctx) {
  const { orgSlug, id } = await params;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const result = await recordPayment(orgSlug, { ...body, invoiceId: id } as never);
  if (!result.ok) return fromAction(result);
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  return apiData(await getInvoice(m.membership.org.id, id), { status: 201 });
}
