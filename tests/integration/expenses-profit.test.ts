import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createFixtures } from "../support/fixtures";

let currentUser: { id: string; name: string; email: string } | null = null;
vi.mock("@/lib/session", () => ({
  getSession: async () => (currentUser ? { user: currentUser, session: {} } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { db } = await import("@/db");
const { bill, orderItem, product, stockMovement } = await import("@/db/schema");
const { createCustomer } = await import("@/features/customers/actions");
const { createProduct } = await import("@/features/products/actions");
const { confirmOrder, createOrder } = await import("@/features/orders/actions");
const { createInvoiceFromOrder } = await import("@/features/invoices/actions");
const { createSupplier } = await import("@/features/suppliers/actions");
const { cancelPurchase, createPurchase, receivePurchase } =
  await import("@/features/purchases/actions");
const { createBill, payBill, voidBill } = await import("@/features/bills/actions");
const { getPayables } = await import("@/features/bills/queries");
const { profitByMonth } = await import("@/features/profit/queries");

const fx = createFixtures();
let owner: Awaited<ReturnType<typeof fx.makeUser>>;
let staff: Awaited<ReturnType<typeof fx.makeUser>>;
let shop: Awaited<ReturnType<typeof fx.makeOrg>>;
const today = () => new Date().toISOString().slice(0, 10);
function ok<T>(r: { ok: true; data: T } | { ok: false; error: string }): T {
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

beforeAll(async () => {
  owner = await fx.makeUser("fin-owner");
  staff = await fx.makeUser("fin-staff");
  shop = await fx.makeOrg("fin");
  await fx.addMember(shop.id, owner.id, "owner");
  await fx.addMember(shop.id, staff.id, "staff");
});
afterAll(fx.cleanup);

describe("purchasing, expenses and profit", () => {
  let supplierId: string;
  let productId: string;
  let purchaseId: string;

  it("adds suppliers with unique names", async () => {
    currentUser = owner;
    supplierId = ok(await createSupplier(shop.slug, { name: "Acme Wholesale" })).id;
    const dupe = await createSupplier(shop.slug, { name: "acme wholesale" });
    expect(dupe).toMatchObject({ ok: false, error: expect.stringMatching(/already exists/) });
  });

  it("receives a purchase into stock at a weighted average cost and raises a bill", async () => {
    productId = ok(
      await createProduct(shop.slug, {
        name: "Widget",
        sku: "W-1",
        price: "50",
        cost: "10",
        lowStockThreshold: "2",
        openingStock: "10",
      }),
    ).id;
    purchaseId = ok(
      await createPurchase(shop.slug, {
        supplierId,
        lines: [{ productId, quantity: 10, unitCost: "20.00" }],
      }),
    ).id;
    const { billId } = ok(await receivePurchase(shop.slug, { purchaseId }));

    const [p] = await db.select().from(product).where(eq(product.id, productId));
    expect(p).toMatchObject({ stockQty: 20, costCents: 1500 });
    const moves = await db
      .select()
      .from(stockMovement)
      .where(eq(stockMovement.purchaseOrderId, purchaseId));
    expect(moves).toEqual([expect.objectContaining({ qtyDelta: 10, reason: "purchase" })]);
    const [b] = await db.select().from(bill).where(eq(bill.id, billId));
    expect(b).toMatchObject({ category: "inventory", amountCents: 20000, status: "unpaid" });
    expect(b.dueAt.getTime() - b.incurredAt.getTime()).toBe(30 * 86_400_000);

    expect(await receivePurchase(shop.slug, { purchaseId })).toMatchObject({ ok: false });
    expect(await cancelPurchase(shop.slug, { purchaseId })).toMatchObject({ ok: false });
    expect(await voidBill(shop.slug, { billId })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/pay it instead/),
    });
    expect((await getPayables(shop.id)).owedCents).toBe(20000);
  });

  it("freezes cost on confirmed sales and builds profit and loss", async () => {
    const c = ok(await createCustomer(shop.slug, { name: "Buyer" }));
    const o = ok(
      await createOrder(shop.slug, { customerId: c.id, lines: [{ productId, quantity: 4 }] }),
    );
    ok(await confirmOrder(shop.slug, { orderId: o.id }));
    const [item] = await db.select().from(orderItem).where(eq(orderItem.orderId, o.id));
    expect(item.unitCostCents).toBe(1500);
    ok(await createInvoiceFromOrder(shop.slug, { orderId: o.id }));

    ok(
      await createBill(shop.slug, {
        category: "rent",
        description: "Rent",
        amount: "30",
        incurredOn: today(),
        paid: true,
        method: "bank_transfer",
      }),
    );
    const marketing = ok(
      await createBill(shop.slug, {
        category: "marketing",
        description: "Flyers",
        amount: "5",
        incurredOn: today(),
        dueOn: today(),
      }),
    );
    ok(await voidBill(shop.slug, { billId: marketing.id }));

    const [, now] = await profitByMonth(shop.id, 2);
    expect(now).toMatchObject({
      revenueCents: 20000, // 4 × 50.00, before tax
      cogsCents: 6000, // 4 × 15.00; the 200.00 stock bill is not an expense
      grossCents: 14000,
      opexCents: 3000, // rent only; the voided bill doesn't count
      netCents: 11000,
      opexByCategory: { rent: 3000 },
    });
  });

  it("pays bills once, on a sensible date", async () => {
    const b = ok(
      await createBill(shop.slug, {
        category: "utilities",
        description: "Power",
        amount: "12.34",
        incurredOn: today(),
        dueOn: today(),
      }),
    );
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    expect(
      await payBill(shop.slug, { billId: b.id, paidOn: tomorrow, method: "card" }),
    ).toMatchObject({ ok: false });
    ok(await payBill(shop.slug, { billId: b.id, paidOn: today(), method: "card" }));
    expect(
      await payBill(shop.slug, { billId: b.id, paidOn: today(), method: "card" }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/already paid/) });
  });

  it("validates expenses and keeps them from staff", async () => {
    const bad = await createBill(shop.slug, {
      category: "inventory" as never,
      description: "",
      amount: "-1",
      incurredOn: today(),
      paid: true,
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok)
      expect(Object.keys(bad.fieldErrors ?? {}).sort()).toEqual([
        "amount",
        "category",
        "description",
      ]);

    currentUser = staff;
    expect(
      await createBill(shop.slug, {
        category: "rent",
        description: "x",
        amount: "1",
        incurredOn: today(),
      }),
    ).toMatchObject({ ok: false, code: "forbidden" });
    expect(
      await createPurchase(shop.slug, {
        supplierId,
        lines: [{ productId, quantity: 1, unitCost: 1 }],
      }),
    ).toMatchObject({ ok: false, code: "forbidden" });
  });
});
