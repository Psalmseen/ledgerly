import { createCustomer } from "@/features/customers/actions";
import { getCustomer, listCustomers } from "@/features/customers/queries";
import { customerSortable } from "@/features/customers/schemas";
import { apiData, apiMembership, fromAction, pageMeta, readJson, searchObject } from "@/lib/api";
import { parseListParams } from "@/lib/list-params";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/customers">;

/** GET: list customers. Query: q, page, sort (name|email|createdAt, "-" for desc), status (active|archived|all). */
export async function GET(req: Request, { params }: Ctx) {
  const { orgSlug } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const list = parseListParams(searchObject(req), customerSortable, "name");
  const { rows, total } = await listCustomers(m.membership.org.id, list);
  return apiData(rows, { meta: pageMeta(list.page, list.pageSize, total) });
}

/** POST: create a customer. */
export async function POST(req: Request, { params }: Ctx) {
  const { orgSlug } = await params;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const result = await createCustomer(orgSlug, body as never);
  if (!result.ok) return fromAction(result);
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  return apiData(await getCustomer(m.membership.org.id, result.data.id), { status: 201 });
}
