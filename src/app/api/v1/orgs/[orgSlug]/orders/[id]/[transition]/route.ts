import { cancelOrder, confirmOrder, fulfilOrder } from "@/features/orders/actions";
import { getOrder } from "@/features/orders/queries";
import { apiData, apiError, apiMembership, fromAction } from "@/lib/api";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/orders/[id]/[transition]">;

const transitions = { confirm: confirmOrder, fulfil: fulfilOrder, cancel: cancelOrder };

/** POST /confirm, /fulfil or /cancel: move the order along. Returns the updated order. */
export async function POST(_req: Request, { params }: Ctx) {
  const { orgSlug, id, transition } = await params;
  if (!Object.hasOwn(transitions, transition)) {
    return apiError("not_found", "Use confirm, fulfil or cancel.");
  }
  const result = await transitions[transition as keyof typeof transitions](orgSlug, {
    orderId: id,
  });
  if (!result.ok) return fromAction(result);
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  return apiData(await getOrder(m.membership.org.id, id));
}
