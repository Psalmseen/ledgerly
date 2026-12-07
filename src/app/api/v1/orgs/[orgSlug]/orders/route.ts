import { createOrder } from "@/features/orders/actions";
import { getOrder, listOrders } from "@/features/orders/queries";
import { orderSortable, orderStatuses } from "@/features/orders/schemas";
import { apiData, apiMembership, fromAction, pageMeta, readJson, searchObject } from "@/lib/api";
import { parseListParams } from "@/lib/list-params";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/orders">;

/** GET: list orders. Query: q, page, sort (number|createdAt|total), status (draft|confirmed|fulfilled|cancelled). */
export async function GET(req: Request, { params }: Ctx) {
  const { orgSlug } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const sp = searchObject(req);
  const list = parseListParams(sp, orderSortable, "-number");
  const status = (orderStatuses as readonly string[]).includes(sp.status ?? "") ? sp.status : "all";
  const { rows, total } = await listOrders(m.membership.org.id, { ...list, status });
  return apiData(rows, { meta: pageMeta(list.page, list.pageSize, total) });
}

/** POST: create a draft order. Body: { customerId, notes?, lines: [{ productId, quantity }] }. */
export async function POST(req: Request, { params }: Ctx) {
  const { orgSlug } = await params;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const result = await createOrder(orgSlug, body as never);
  if (!result.ok) return fromAction(result);
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  return apiData(await getOrder(m.membership.org.id, result.data.id), { status: 201 });
}
