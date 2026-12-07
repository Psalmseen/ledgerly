import { searchOrg } from "@/features/search/queries";
import { apiData, apiMembership } from "@/lib/api";

/** GET ?q=: customers and products by name, orders and invoices by number. */
export async function GET(req: Request, { params }: RouteContext<"/api/v1/orgs/[orgSlug]/search">) {
  const { orgSlug } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return apiData(await searchOrg(m.membership.org, q));
}
