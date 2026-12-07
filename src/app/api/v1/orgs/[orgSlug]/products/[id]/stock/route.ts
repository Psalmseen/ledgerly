import { adjustStock } from "@/features/products/actions";
import { fromAction, readJson } from "@/lib/api";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/products/[id]/stock">;

/** POST: adjust stock. Body: { qtyDelta, reason: restock|adjustment|damage|return, note? }. */
export async function POST(req: Request, { params }: Ctx) {
  const { orgSlug, id } = await params;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  return fromAction(await adjustStock(orgSlug, { ...body, productId: id } as never));
}
