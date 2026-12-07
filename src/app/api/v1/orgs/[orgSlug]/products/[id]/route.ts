import { updateProduct } from "@/features/products/actions";
import { getProduct } from "@/features/products/queries";
import { apiData, apiError, apiMembership, fromAction, readJson } from "@/lib/api";
import { centsToInput } from "@/lib/money";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/products/[id]">;

export async function GET(_req: Request, { params }: Ctx) {
  const { orgSlug, id } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const row = await getProduct(m.membership.org.id, id);
  return row ? apiData(row) : apiError("not_found", "Product not found.");
}

/** PATCH: update name, sku, description, price, cost or lowStockThreshold. Stock changes go through /stock. */
export async function PATCH(req: Request, { params }: Ctx) {
  const { orgSlug, id } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const current = await getProduct(m.membership.org.id, id);
  if (!current) return apiError("not_found", "Product not found.");

  const pick = <T>(key: string, fallback: T) => (key in body ? body[key] : fallback);
  const result = await updateProduct(orgSlug, {
    id,
    name: pick("name", current.name),
    sku: pick("sku", current.sku),
    description: pick("description", current.description ?? ""),
    price: pick("price", centsToInput(current.priceCents)),
    cost: pick("cost", centsToInput(current.costCents)),
    lowStockThreshold: pick("lowStockThreshold", current.lowStockThreshold),
  } as never);
  if (!result.ok) return fromAction(result);
  return apiData(await getProduct(m.membership.org.id, id));
}
