import { getOrder } from "@/features/orders/queries";
import { apiData, apiError, apiMembership } from "@/lib/api";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/orders/[id]">;

/** GET: one order with its lines. */
export async function GET(_req: Request, { params }: Ctx) {
  const { orgSlug, id } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const row = await getOrder(m.membership.org.id, id);
  return row ? apiData(row) : apiError("not_found", "Order not found.");
}
