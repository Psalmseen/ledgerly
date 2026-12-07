import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createFixtures } from "../support/fixtures";

let currentUser: { id: string; name: string; email: string } | null = null;
vi.mock("@/lib/session", () => ({
  getSession: async () => (currentUser ? { user: currentUser, session: {} } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { db } = await import("@/db");
const { invoice, organizationSettings, product, salesOrder, stockMovement } =
  await import("@/db/schema");
const { createCustomer } = await import("@/features/customers/actions");
const { createProduct } = await import("@/features/products/actions");
const { cancelOrder, confirmOrder, createOrder, fulfilOrder } =
  await import("@/features/orders/actions");
const { createInvoiceFromOrder, recordPayment, voidInvoice } =
  await import("@/features/invoices/actions");
const { getInvoice } = await import("@/features/invoices/queries");
const { invoiceDisplayStatus } = await import("@/lib/documents");

const fx = createFixtures();
let owner: Awaited<ReturnType<typeof fx.makeUser>>;
let staff: Awaited<ReturnType<typeof fx.makeUser>>;
let outsider: Awaited<ReturnType<typeof fx.makeUser>>;
let shop: Awaited<ReturnType<typeof fx.makeOrg>>;
let other: Awaited<ReturnType<typeof fx.makeOrg>>;
let customerId: string;
let mugId: string;
let teaId: string;

const as = (u: typeof owner) => {
  currentUser = u;
};
function ok<T>(r: { ok: true; data: T } | { ok: false; error: string }): T {
  if (!r.ok) throw new Error(r.error);
  return r.data;
}
const stockOf = async (id: string) =>
  (await db.select({ q: product.stockQty }).from(product).where(eq(product.id, id)))[0].q;
const today = () => new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  owner = await fx.makeUser("owner");
  staff = await fx.makeUser("staff");
  outsider = await fx.makeUser("outsider");
  shop = await fx.makeOrg("shop");
  other = await fx.makeOrg("other");
  await fx.addMember(shop.id, owner.id, "owner");
  await fx.addMember(shop.id, staff.id, "staff");
  await fx.addMember(other.id, outsider.id, "owner");
  await db
    .insert(organizationSettings)
    .values({ organizationId: shop.id, taxRateBps: 750, paymentTermsDays: 30 });

  as(owner);
  customerId = ok(await createCustomer(shop.slug, { name: "Ada" })).id;
  const base = { cost: "1", lowStockThreshold: "0", description: "" };
  mugId = ok(
    await createProduct(shop.slug, {
      ...base,
      name: "Mug",
      sku: "MUG",
      price: "12.00",
      openingStock: "10",
    }),
  ).id;
  teaId = ok(
    await createProduct(shop.slug, {
      ...base,
      name: "Tea",
      sku: "TEA",
      price: "3.50",
      openingStock: "4",
    }),
  ).id;
});

afterAll(fx.cleanup);

describe("orders", () => {
  it("numbers orders per organization and prices them with tax", async () => {
    as(staff);
    const a = ok(
      await createOrder(shop.slug, { customerId, lines: [{ productId: mugId, quantity: 2 }] }),
    );
    const b = ok(
      await createOrder(shop.slug, {
        customerId,
        lines: [
          { productId: mugId, quantity: 1 },
          { productId: teaId, quantity: 3 },
        ],
      }),
    );
    const [oa] = await db.select().from(salesOrder).where(eq(salesOrder.id, a.id));
    const [ob] = await db.select().from(salesOrder).where(eq(salesOrder.id, b.id));
    expect(ob.number).toBe(oa.number + 1);
    // 12.00 + 3 × 3.50 = 22.50; 7.5% tax = 1.69 (rounded); total 24.19
    expect(ob).toMatchObject({
      subtotalCents: 2250,
      taxCents: 169,
      totalCents: 2419,
      status: "draft",
    });
    expect(await stockOf(mugId)).toBe(10); // drafts don't touch stock
  });

  it("refuses customers and products from another organization", async () => {
    as(outsider);
    const r = await createOrder(other.slug, {
      customerId,
      lines: [{ productId: mugId, quantity: 1 }],
    });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/customer/) });
  });

  it("refuses duplicate product lines", async () => {
    as(owner);
    const r = await createOrder(shop.slug, {
      customerId,
      lines: [
        { productId: mugId, quantity: 1 },
        { productId: mugId, quantity: 2 },
      ],
    });
    expect(r.ok).toBe(false);
  });

  it("confirms all-or-nothing: a shortage on one line leaves every stock level untouched", async () => {
    as(owner);
    const { id } = ok(
      await createOrder(shop.slug, {
        customerId,
        lines: [
          { productId: mugId, quantity: 1 },
          { productId: teaId, quantity: 99 },
        ],
      }),
    );
    const r = await confirmOrder(shop.slug, { orderId: id });
    expect(r).toMatchObject({
      ok: false,
      error: expect.stringMatching(/Not enough stock: Tea \(need 99, have 4\)/),
    });
    expect(await stockOf(mugId)).toBe(10);
    expect(await stockOf(teaId)).toBe(4);
  });

  it("never oversells when two orders race for the last units", async () => {
    as(owner);
    const mk = async () =>
      ok(await createOrder(shop.slug, { customerId, lines: [{ productId: teaId, quantity: 3 }] }))
        .id;
    const [o1, o2] = await Promise.all([mk(), mk()]);
    const results = await Promise.all([
      confirmOrder(shop.slug, { orderId: o1 }),
      confirmOrder(shop.slug, { orderId: o2 }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await stockOf(teaId)).toBe(1);
  });

  it("fulfils confirmed orders only, and fulfilled orders can't be cancelled", async () => {
    as(owner);
    const { id } = ok(
      await createOrder(shop.slug, { customerId, lines: [{ productId: mugId, quantity: 1 }] }),
    );
    expect(await fulfilOrder(shop.slug, { orderId: id })).toMatchObject({ ok: false });
    ok(await confirmOrder(shop.slug, { orderId: id }));
    ok(await fulfilOrder(shop.slug, { orderId: id }));
    expect(await cancelOrder(shop.slug, { orderId: id })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/Fulfilled/),
    });
    expect(await stockOf(mugId)).toBe(9);
    // put it back for the next tests
    await db.update(product).set({ stockQty: 10 }).where(eq(product.id, mugId));
  });

  it("confirm deducts stock with ledger entries; cancel returns it", async () => {
    as(owner);
    const { id } = ok(
      await createOrder(shop.slug, { customerId, lines: [{ productId: mugId, quantity: 4 }] }),
    );
    ok(await confirmOrder(shop.slug, { orderId: id }));
    expect(await stockOf(mugId)).toBe(6);
    ok(await cancelOrder(shop.slug, { orderId: id }));
    expect(await stockOf(mugId)).toBe(10);
    const moves = await db.select().from(stockMovement).where(eq(stockMovement.orderId, id));
    expect(moves.map((m) => [m.reason, m.qtyDelta]).sort()).toEqual([
      ["cancellation", 4],
      ["sale", -4],
    ]);
    expect((await confirmOrder(shop.slug, { orderId: id })).ok).toBe(false);
  });
});

describe("invoices and payments", () => {
  let orderId: string;
  let invoiceId: string;

  beforeAll(async () => {
    as(owner);
    orderId = ok(
      await createOrder(shop.slug, { customerId, lines: [{ productId: mugId, quantity: 5 }] }),
    ).id;
  });

  it("only invoices confirmed orders, once", async () => {
    as(owner);
    expect(await createInvoiceFromOrder(shop.slug, { orderId })).toMatchObject({ ok: false });
    ok(await confirmOrder(shop.slug, { orderId }));
    invoiceId = ok(await createInvoiceFromOrder(shop.slug, { orderId })).id;
    expect(await createInvoiceFromOrder(shop.slug, { orderId })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/already has an invoice/),
    });

    const [inv] = await db.select().from(invoice).where(eq(invoice.id, invoiceId));
    expect(inv.totalCents).toBe(6450); // 5 × 12.00 + 7.5%
    const days = Math.round((+inv.dueAt - +inv.issuedAt) / 86_400_000);
    expect(days).toBe(30);
  });

  it("blocks cancelling an order that has a live invoice", async () => {
    as(owner);
    expect(await cancelOrder(shop.slug, { orderId })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/Void/),
    });
  });

  it("does not let staff take payments", async () => {
    as(staff);
    expect(
      await recordPayment(shop.slug, { invoiceId, amount: "1", method: "cash", paidOn: today() }),
    ).toMatchObject({
      ok: false,
    });
  });

  it("takes partial payments, refuses overpayment, then marks paid", async () => {
    as(owner);
    const first = ok(
      await recordPayment(shop.slug, { invoiceId, amount: "40", method: "card", paidOn: today() }),
    );
    expect(first).toEqual({ status: "open", balanceCents: 2450 });

    const over = await recordPayment(shop.slug, {
      invoiceId,
      amount: "30",
      method: "cash",
      paidOn: today(),
    });
    expect(over).toMatchObject({ ok: false, error: expect.stringMatching(/more than/) });

    const inv = (await getInvoice(shop.id, invoiceId))!;
    expect(invoiceDisplayStatus(inv)).toBe("partially_paid");
    expect(await voidInvoice(shop.slug, { invoiceId })).toMatchObject({ ok: false });

    const last = ok(
      await recordPayment(shop.slug, {
        invoiceId,
        amount: "24.50",
        method: "bank_transfer",
        paidOn: today(),
        reference: "TX-9",
      }),
    );
    expect(last).toEqual({ status: "paid", balanceCents: 0 });
    expect(
      await recordPayment(shop.slug, { invoiceId, amount: "1", method: "cash", paidOn: today() }),
    ).toMatchObject({
      ok: false,
    });
    expect((await getInvoice(shop.id, invoiceId))!.payments).toHaveLength(2);
  });

  it("rejects future-dated payments", async () => {
    as(owner);
    const r = await recordPayment(shop.slug, {
      invoiceId,
      amount: "1",
      method: "cash",
      paidOn: "2999-01-01",
    });
    expect(r.ok).toBe(false);
  });

  it("voids an unpaid invoice and allows re-invoicing the order", async () => {
    as(owner);
    const oid = ok(
      await createOrder(shop.slug, { customerId, lines: [{ productId: mugId, quantity: 1 }] }),
    ).id;
    ok(await confirmOrder(shop.slug, { orderId: oid }));
    const first = ok(await createInvoiceFromOrder(shop.slug, { orderId: oid })).id;
    ok(await voidInvoice(shop.slug, { invoiceId: first }));
    const second = ok(await createInvoiceFromOrder(shop.slug, { orderId: oid })).id;
    expect(second).not.toBe(first);
    ok(await voidInvoice(shop.slug, { invoiceId: second }));
    ok(await cancelOrder(shop.slug, { orderId: oid }));
  });

  it("derives overdue from the due date", () => {
    const past = new Date(Date.now() - 86_400_000);
    expect(
      invoiceDisplayStatus({ status: "open", dueAt: past, totalCents: 100, amountPaidCents: 0 }),
    ).toBe("overdue");
    expect(
      invoiceDisplayStatus({ status: "paid", dueAt: past, totalCents: 100, amountPaidCents: 100 }),
    ).toBe("paid");
  });

  it("hides invoices from other organizations", async () => {
    expect(await getInvoice(other.id, invoiceId)).toBeNull();
    as(outsider);
    expect(
      await recordPayment(other.slug, { invoiceId, amount: "1", method: "cash", paidOn: today() }),
    ).toMatchObject({
      ok: false,
      error: "Invoice not found.",
    });
  });
});
