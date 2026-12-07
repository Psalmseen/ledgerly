import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createFixtures } from "../support/fixtures";

let currentUser: { id: string; name: string; email: string } | null = null;
vi.mock("@/lib/session", () => ({
  getSession: async () => (currentUser ? { user: currentUser, session: {} } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { db } = await import("@/db");
const { organization, payment } = await import("@/db/schema");
const { createCustomer } = await import("@/features/customers/actions");
const { createProduct } = await import("@/features/products/actions");
const { confirmOrder, createOrder } = await import("@/features/orders/actions");
const { createInvoiceFromOrder, recordPayment } = await import("@/features/invoices/actions");
const { updateSettings } = await import("@/features/settings/actions");
const { getOrgSettings } = await import("@/features/settings/queries");
const dash = await import("@/features/dashboard/queries");
const { env } = await import("@/env");

const fx = createFixtures();
let owner: Awaited<ReturnType<typeof fx.makeUser>>;
let admin: Awaited<ReturnType<typeof fx.makeUser>>;
let shop: Awaited<ReturnType<typeof fx.makeOrg>>;
const as = (u: typeof owner) => {
  currentUser = u;
};
function ok<T>(r: { ok: true; data: T } | { ok: false; error: string }): T {
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

beforeAll(async () => {
  owner = await fx.makeUser("owner");
  admin = await fx.makeUser("admin");
  shop = await fx.makeOrg("dash");
  await fx.addMember(shop.id, owner.id, "owner");
  await fx.addMember(shop.id, admin.id, "admin");
});
afterAll(fx.cleanup);

describe("settings", () => {
  it("uses defaults until saved, then applies tax to new orders", async () => {
    expect(await getOrgSettings(shop.id)).toMatchObject({ currency: "USD", taxRateBps: 0 });
    as(owner);
    ok(
      await updateSettings(shop.slug, {
        name: "Dash Shop",
        currency: "NGN",
        taxRate: "7.5",
        invoicePrefix: "DS-",
        paymentTermsDays: "30",
      }),
    );
    expect(await getOrgSettings(shop.id)).toEqual({
      currency: "NGN",
      taxRateBps: 750,
      invoicePrefix: "DS-",
      paymentTermsDays: 30,
    });
    const [org] = await db.select().from(organization).where(eq(organization.id, shop.id));
    expect(org.name).toBe("Dash Shop");
  });

  it("is owner-only and validated", async () => {
    as(admin);
    const input = {
      name: "X Shop",
      currency: "USD" as const,
      taxRate: "5",
      invoicePrefix: "",
      paymentTermsDays: "7",
    };
    expect(await updateSettings(shop.slug, input)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/role/),
    });
    as(owner);
    const bad = await updateSettings(shop.slug, {
      ...input,
      taxRate: "150",
      paymentTermsDays: "900",
    });
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    expect(Object.keys(bad.fieldErrors ?? {}).sort()).toEqual(["paymentTermsDays", "taxRate"]);
  });
});

describe("dashboard", () => {
  beforeAll(async () => {
    as(owner);
    const c = ok(await createCustomer(shop.slug, { name: "Top Buyer" }));
    const p = ok(
      await createProduct(shop.slug, {
        name: "Widget",
        sku: "W",
        price: "100",
        cost: "40",
        lowStockThreshold: "5",
        openingStock: "6",
      }),
    );
    const o = ok(
      await createOrder(shop.slug, { customerId: c.id, lines: [{ productId: p.id, quantity: 2 }] }),
    );
    ok(await confirmOrder(shop.slug, { orderId: o.id }));
    const inv = ok(await createInvoiceFromOrder(shop.slug, { orderId: o.id }));
    ok(
      await recordPayment(shop.slug, {
        invoiceId: inv.id,
        amount: "50",
        method: "cash",
        paidOn: new Date().toISOString().slice(0, 10),
      }),
    );
    // An older payment, two months back, to test month bucketing.
    const twoMonthsAgo = new Date();
    twoMonthsAgo.setUTCMonth(twoMonthsAgo.getUTCMonth() - 2, 15);
    await db.update(payment).set({ paidAt: twoMonthsAgo }).where(eq(payment.invoiceId, inv.id));
    ok(
      await recordPayment(shop.slug, {
        invoiceId: inv.id,
        amount: "25",
        method: "cash",
        paidOn: new Date().toISOString().slice(0, 10),
      }),
    );
  });

  it("buckets cash by month with empty months filled", async () => {
    const months = await dash.revenueByMonth(shop.id);
    expect(months).toHaveLength(12);
    expect(months.at(-1)!.cents).toBe(2500);
    expect(months.at(-3)!.cents).toBe(5000);
    expect(months.at(-2)!.cents).toBe(0);
  });

  it("computes KPIs", async () => {
    const k = await dash.getKpis(shop.id);
    expect(k.revenueThisMonthCents).toBe(2500);
    // 2 × 100.00 + 7.5% = 215.00, minus 75.00 paid
    expect(k.outstandingCents).toBe(14000);
    expect(k.outstandingCount).toBe(1);
    expect(k.overdueCount).toBe(0);
    expect(k.ordersThisMonth.confirmed).toBe(1);
    expect(k.lowStockCount).toBe(1); // 4 left, alert at 5
  });

  it("ranks products and customers", async () => {
    expect(await dash.topProducts(shop.id)).toEqual([
      expect.objectContaining({ name: "Widget", units: 2, cents: 20000 }),
    ]);
    expect(await dash.topCustomers(shop.id)).toEqual([
      expect.objectContaining({ name: "Top Buyer", cents: 7500 }),
    ]);
    expect((await dash.lowStockProducts(shop.id))[0]).toMatchObject({
      name: "Widget",
      stockQty: 4,
    });
    expect((await dash.recentActivity(shop.id)).length).toBeGreaterThan(3);
  });
});

describe("demo account", () => {
  it("can read but not write", async () => {
    const demo = await fx.makeUser("demo-guard");
    await fx.addMember(shop.id, demo.id, "owner");
    as({ ...demo, email: env.DEMO_EMAIL });
    const r = await createCustomer(shop.slug, { name: "Should not exist" });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/read-only demo/) });
  });
});
