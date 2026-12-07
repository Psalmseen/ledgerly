import { createInvoiceFromOrder } from "@/features/invoices/actions";
import { getInvoice, listInvoices } from "@/features/invoices/queries";
import { invoiceFilters, invoiceSortable } from "@/features/invoices/schemas";
import { apiData, apiMembership, fromAction, pageMeta, readJson, searchObject } from "@/lib/api";
import { parseListParams } from "@/lib/list-params";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/invoices">;

/** GET: list invoices. Query: q, page, sort (number|issuedAt|dueAt|total), status (open|overdue|paid|void). */
export async function GET(req: Request, { params }: Ctx) {
  const { orgSlug } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const sp = searchObject(req);
  const list = parseListParams(sp, invoiceSortable, "-number");
  const filter = (invoiceFilters as readonly string[]).includes(sp.status ?? "")
    ? sp.status
    : "all";
  const { rows, total } = await listInvoices(m.membership.org.id, { ...list, filter });
  return apiData(rows, { meta: pageMeta(list.page, list.pageSize, total) });
}

/** POST: invoice a confirmed order. Body: { orderId }. */
export async function POST(req: Request, { params }: Ctx) {
  const { orgSlug } = await params;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const result = await createInvoiceFromOrder(orgSlug, body as never);
  if (!result.ok) return fromAction(result);
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  return apiData(await getInvoice(m.membership.org.id, result.data.id), { status: 201 });
}
