import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createFixtures } from "../support/fixtures";

let currentUser: { id: string; name: string; email: string } | null = null;
vi.mock("@/lib/session", () => ({
  getSession: async () => (currentUser ? { user: currentUser, session: {} } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const customers = await import("@/app/api/v1/orgs/[orgSlug]/customers/route");
const customer = await import("@/app/api/v1/orgs/[orgSlug]/customers/[id]/route");
const products = await import("@/app/api/v1/orgs/[orgSlug]/products/route");
const stock = await import("@/app/api/v1/orgs/[orgSlug]/products/[id]/stock/route");
const orders = await import("@/app/api/v1/orgs/[orgSlug]/orders/route");
const transition = await import("@/app/api/v1/orgs/[orgSlug]/orders/[id]/[transition]/route");
const invoices = await import("@/app/api/v1/orgs/[orgSlug]/invoices/route");
const payments = await import("@/app/api/v1/orgs/[orgSlug]/invoices/[id]/payments/route");

const fx = createFixtures();
let owner: Awaited<ReturnType<typeof fx.makeUser>>;
let staff: Awaited<ReturnType<typeof fx.makeUser>>;
let outsider: Awaited<ReturnType<typeof fx.makeUser>>;
let slug: string;

const ctx = <P extends Record<string, string>>(p: P) => ({ params: Promise.resolve(p) });
const req = (method: string, body?: unknown, query = "") =>
  new Request(`http://localhost/api/v1/x${query}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
async function call(res: Response | Promise<Response>) {
  const r = await res;
  return { status: r.status, json: await r.json() };
}

beforeAll(async () => {
  owner = await fx.makeUser("api-owner");
  staff = await fx.makeUser("api-staff");
  outsider = await fx.makeUser("api-out");
  const org = await fx.makeOrg("api");
  slug = org.slug;
  await fx.addMember(org.id, owner.id, "owner");
  await fx.addMember(org.id, staff.id, "staff");
});
afterAll(fx.cleanup);

describe("REST API", () => {
  it("needs a session and membership", async () => {
    currentUser = null;
    expect((await call(customers.GET(req("GET"), ctx({ orgSlug: slug })))).status).toBe(401);
    currentUser = outsider;
    const r = await call(customers.GET(req("GET"), ctx({ orgSlug: slug })));
    expect(r).toEqual({
      status: 404,
      json: { error: { code: "not_found", message: "Organization not found." } },
    });
  });

  it("runs order to cash end to end", async () => {
    currentUser = owner;
    const c = await call(
      customers.POST(req("POST", { name: "Ada", email: "ADA@x.io" }), ctx({ orgSlug: slug })),
    );
    expect(c.status).toBe(201);
    expect(c.json.data).toMatchObject({ name: "Ada", email: "ada@x.io" });

    const patched = await call(
      customer.PATCH(req("PATCH", { city: "Lagos" }), ctx({ orgSlug: slug, id: c.json.data.id })),
    );
    expect(patched.json.data).toMatchObject({ name: "Ada", address: { city: "Lagos" } });

    const p = await call(
      products.POST(
        req("POST", {
          name: "Pen",
          sku: "pen-1",
          price: 2.5,
          cost: "1",
          lowStockThreshold: 1,
          openingStock: 3,
        }),
        ctx({ orgSlug: slug }),
      ),
    );
    expect(p.json.data).toMatchObject({ sku: "PEN-1", priceCents: 250, stockQty: 3 });

    const s = await call(
      stock.POST(
        req("POST", { qtyDelta: 2, reason: "restock" }),
        ctx({ orgSlug: slug, id: p.json.data.id }),
      ),
    );
    expect(s.json.data).toEqual({ stockQty: 5 });

    const o = await call(
      orders.POST(
        req("POST", {
          customerId: c.json.data.id,
          lines: [{ productId: p.json.data.id, quantity: 4 }],
        }),
        ctx({ orgSlug: slug }),
      ),
    );
    expect(o.status).toBe(201);
    const orderId = o.json.data.id;
    const confirmed = await call(
      transition.POST(req("POST"), ctx({ orgSlug: slug, id: orderId, transition: "confirm" })),
    );
    expect(confirmed.json.data.status).toBe("confirmed");
    expect(
      (
        await call(
          transition.POST(req("POST"), ctx({ orgSlug: slug, id: orderId, transition: "explode" })),
        )
      ).status,
    ).toBe(404);

    const inv = await call(invoices.POST(req("POST", { orderId }), ctx({ orgSlug: slug })));
    expect(inv.status).toBe(201);
    const pay = await call(
      payments.POST(
        req("POST", {
          amount: "1.00",
          method: "cash",
          paidOn: new Date().toISOString().slice(0, 10),
        }),
        ctx({ orgSlug: slug, id: inv.json.data.id }),
      ),
    );
    expect(pay.status).toBe(201);
    expect(pay.json.data.amountPaidCents).toBe(100);

    const list = await call(
      invoices.GET(req("GET", undefined, "?status=open"), ctx({ orgSlug: slug })),
    );
    expect(list.json.meta).toMatchObject({ page: 1, total: 1, pageCount: 1 });

    const over = await call(
      payments.POST(
        req("POST", {
          amount: "999",
          method: "cash",
          paidOn: new Date().toISOString().slice(0, 10),
        }),
        ctx({ orgSlug: slug, id: inv.json.data.id }),
      ),
    );
    expect(over.status).toBe(409);
  });

  it("maps validation, role and body errors", async () => {
    currentUser = owner;
    const bad = await call(
      customers.POST(req("POST", { name: "", email: "nope" }), ctx({ orgSlug: slug })),
    );
    expect(bad.status).toBe(422);
    expect(Object.keys(bad.json.error.fields).sort()).toEqual(["email", "name"]);
    expect((await call(customers.POST(req("POST", "{oops"), ctx({ orgSlug: slug })))).status).toBe(
      422,
    );

    currentUser = staff;
    const denied = await call(
      products.POST(
        req("POST", {
          name: "X",
          sku: "X",
          price: 1,
          cost: 0,
          lowStockThreshold: 0,
          openingStock: 0,
        }),
        ctx({ orgSlug: slug }),
      ),
    );
    expect(denied.status).toBe(403);
  });
});
