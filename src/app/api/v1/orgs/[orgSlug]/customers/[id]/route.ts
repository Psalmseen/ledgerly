import { updateCustomer } from "@/features/customers/actions";
import { getCustomer } from "@/features/customers/queries";
import { apiData, apiError, apiMembership, fromAction, readJson } from "@/lib/api";

type Ctx = RouteContext<"/api/v1/orgs/[orgSlug]/customers/[id]">;

export async function GET(_req: Request, { params }: Ctx) {
  const { orgSlug, id } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const row = await getCustomer(m.membership.org.id, id);
  return row ? apiData(row) : apiError("not_found", "Customer not found.");
}

const editable = [
  "name",
  "email",
  "phone",
  "company",
  "line1",
  "city",
  "state",
  "postalCode",
  "country",
  "notes",
] as const;

/** PATCH: update some fields; the rest keep their current values. */
export async function PATCH(req: Request, { params }: Ctx) {
  const { orgSlug, id } = await params;
  const m = await apiMembership(orgSlug);
  if (m.response) return m.response;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const current = await getCustomer(m.membership.org.id, id);
  if (!current) return apiError("not_found", "Customer not found.");

  const flat: Record<string, unknown> = { ...current, ...current.address };
  const merged = Object.fromEntries(
    editable.map((k) => [k, k in body ? body[k] : (flat[k] ?? "")]),
  );
  const result = await updateCustomer(orgSlug, { ...merged, id } as never);
  if (!result.ok) return fromAction(result);
  return apiData(await getCustomer(m.membership.org.id, id));
}
