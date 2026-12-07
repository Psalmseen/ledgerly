import { createProduct } from "@/features/products/actions";
import { getProduct, listProducts } from "@/features/products/queries";
import { productSortable } from "@/features/products/schemas";
import { apiData, apiMembership, fromAction, pageMeta, readJson, searchObject } from "@/lib/api";
import { parseListParams } from "@/lib/list-params";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/products">;

/** GET: list products. Query: q, page, sort (name|sku|price|stock|createdAt), status. */
export async function GET(req: Request, { params }: Ctx) {
  const { orgSlug } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const list = parseListParams(searchObject(req), productSortable, "name");
  const { rows, total } = await listProducts(m.membership.org.id, list);
  return apiData(rows, { meta: pageMeta(list.page, list.pageSize, total) });
}

/** POST: create a product with its opening stock. Money is "12.50" or 12.5. */
export async function POST(req: Request, { params }: Ctx) {
  const { orgSlug } = await params;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const result = await createProduct(orgSlug, body as never);
  if (!result.ok) return fromAction(result);
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  return apiData(await getProduct(m.membership.org.id, result.data.id), { status: 201 });
}
