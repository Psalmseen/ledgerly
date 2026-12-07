import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createFixtures } from "../support/fixtures";

// Server actions read the session from request headers; tests set it directly.
let currentUser: { id: string; name: string; email: string } | null = null;
vi.mock("@/lib/session", () => ({
  getSession: async () => (currentUser ? { user: currentUser, session: {} } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { db } = await import("@/db");
const { activityLog, product, stockMovement } = await import("@/db/schema");
const { createCustomer, updateCustomer, setCustomerArchived } =
  await import("@/features/customers/actions");
const { listCustomers } = await import("@/features/customers/queries");
const { adjustStock, createProduct } = await import("@/features/products/actions");
const { parseListParams } = await import("@/lib/list-params");

const fx = createFixtures();
let owner: Awaited<ReturnType<typeof fx.makeUser>>;
let staff: Awaited<ReturnType<typeof fx.makeUser>>;
let outsider: Awaited<ReturnType<typeof fx.makeUser>>;
let shop: Awaited<ReturnType<typeof fx.makeOrg>>;
let other: Awaited<ReturnType<typeof fx.makeOrg>>;

const as = (u: typeof owner) => {
  currentUser = u;
};
const listParams = (q = "") =>
  parseListParams({ q }, ["name", "email", "createdAt"] as const, "name");

beforeAll(async () => {
  owner = await fx.makeUser("owner");
  staff = await fx.makeUser("staff");
  outsider = await fx.makeUser("outsider");
  shop = await fx.makeOrg("shop");
  other = await fx.makeOrg("other");
  await fx.addMember(shop.id, owner.id, "owner");
  await fx.addMember(shop.id, staff.id, "staff");
  await fx.addMember(other.id, outsider.id, "owner");
});

afterAll(fx.cleanup);

describe("customers", () => {
  it("creates, searches and logs a customer", async () => {
    as(staff);
    const res = await createCustomer(shop.slug, {
      name: "Ada Lovelace",
      email: "ADA@Example.com",
      city: "London",
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const { rows, total } = await listCustomers(shop.id, listParams("lovelace"));
    expect(total).toBe(1);
    expect(rows[0].email).toBe("ada@example.com");

    const log = await db.select().from(activityLog).where(eq(activityLog.entityId, res.data.id));
    expect(log.map((l) => l.action)).toEqual(["created"]);
  });

  it("rejects a duplicate email in the same org but allows it in another", async () => {
    as(owner);
    const dupe = await createCustomer(shop.slug, { name: "Ada Again", email: "ada@example.com" });
    expect(dupe).toMatchObject({ ok: false, error: expect.stringMatching(/already exists/) });

    as(outsider);
    expect((await createCustomer(other.slug, { name: "Ada", email: "ada@example.com" })).ok).toBe(
      true,
    );
  });

  it("validates input on the server", async () => {
    as(owner);
    const res = await createCustomer(shop.slug, { name: "", email: "not-an-email" });
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.fieldErrors?.name).toBeDefined();
    expect(res.fieldErrors?.email).toBeDefined();
  });

  it("keeps tenants apart", async () => {
    as(owner);
    const res = await createCustomer(shop.slug, { name: "Private Customer" });
    if (!res.ok) throw new Error(res.error);

    expect((await listCustomers(other.id, listParams("Private"))).total).toBe(0);

    as(outsider);
    // Not a member of `shop`:
    expect(await updateCustomer(shop.slug, { id: res.data.id, name: "Hacked" })).toMatchObject({
      ok: false,
    });
    // Member of `other`, but the id belongs to `shop`:
    expect(await updateCustomer(other.slug, { id: res.data.id, name: "Hacked" })).toMatchObject({
      ok: false,
      error: "Customer not found.",
    });
  });

  it("records field-level changes and archives", async () => {
    as(owner);
    const res = await createCustomer(shop.slug, { name: "Grace", phone: "111" });
    if (!res.ok) throw new Error(res.error);
    await updateCustomer(shop.slug, { id: res.data.id, name: "Grace Hopper", phone: "222" });
    await setCustomerArchived(shop.slug, { id: res.data.id, archived: true });

    const log = await db
      .select()
      .from(activityLog)
      .where(eq(activityLog.entityId, res.data.id))
      .orderBy(activityLog.createdAt);
    expect(log.map((l) => l.action)).toEqual(["created", "updated", "archived"]);
    expect(log[1].diff).toEqual({
      name: { from: "Grace", to: "Grace Hopper" },
      phone: { from: "111", to: "222" },
    });

    const active = await listCustomers(shop.id, listParams("Grace"));
    expect(active.total).toBe(0);
  });

  it("treats search wildcards literally", async () => {
    as(owner);
    expect((await listCustomers(shop.id, listParams("%"))).total).toBe(0);
  });
});

describe("products and stock", () => {
  let productId: string;

  it("stops staff from creating products", async () => {
    as(staff);
    const res = await createProduct(shop.slug, {
      name: "Mug",
      sku: "MUG-1",
      price: "12.50",
      cost: "4",
      lowStockThreshold: "2",
      openingStock: "5",
    });
    expect(res).toMatchObject({ ok: false, error: expect.stringMatching(/role/) });
  });

  it("creates a product with opening stock in the ledger", async () => {
    as(owner);
    const res = await createProduct(shop.slug, {
      name: "Mug",
      sku: "mug-1",
      price: "12.50",
      cost: "4",
      lowStockThreshold: "2",
      openingStock: "5",
    });
    if (!res.ok) throw new Error(res.error);
    productId = res.data.id;

    const [p] = await db.select().from(product).where(eq(product.id, productId));
    expect(p).toMatchObject({ sku: "MUG-1", priceCents: 1250, costCents: 400, stockQty: 5 });
    const moves = await db
      .select()
      .from(stockMovement)
      .where(eq(stockMovement.productId, productId));
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ qtyDelta: 5, reason: "initial" });
  });

  it("rejects a duplicate SKU regardless of case", async () => {
    as(owner);
    const res = await createProduct(shop.slug, {
      name: "Other mug",
      sku: "Mug-1",
      price: "1",
      cost: "0",
      lowStockThreshold: "0",
      openingStock: "0",
    });
    expect(res).toMatchObject({ ok: false, error: expect.stringMatching(/already used/) });
  });

  it("rejects bad money input", async () => {
    as(owner);
    const res = await createProduct(shop.slug, {
      name: "Bad",
      sku: "BAD",
      price: "12.345",
      cost: "abc",
      lowStockThreshold: "0",
      openingStock: "0",
    });
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.fieldErrors?.price?.[0]).toMatch(/amount/);
    expect(res.fieldErrors?.cost?.[0]).toMatch(/amount/);
  });

  it("never lets stock go negative, even under concurrent removals", async () => {
    as(owner);
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        adjustStock(shop.slug, { productId, qtyDelta: -1, reason: "damage" }),
      ),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(5);
    expect(results.filter((r) => !r.ok)).toHaveLength(3);

    const [p] = await db
      .select({ stockQty: product.stockQty })
      .from(product)
      .where(eq(product.id, productId));
    expect(p.stockQty).toBe(0);

    const ledger = await db
      .select({ qtyDelta: stockMovement.qtyDelta })
      .from(stockMovement)
      .where(and(eq(stockMovement.productId, productId)));
    expect(ledger.reduce((sum, m) => sum + m.qtyDelta, 0)).toBe(0);
  });

  it("restocks and keeps ledger and on-hand in sync", async () => {
    as(owner);
    const res = await adjustStock(shop.slug, {
      productId,
      qtyDelta: 12,
      reason: "restock",
      note: "PO-7",
    });
    expect(res).toEqual({ ok: true, data: { stockQty: 12 } });
  });

  it("does not let staff adjust stock", async () => {
    as(staff);
    expect((await adjustStock(shop.slug, { productId, qtyDelta: 1, reason: "restock" })).ok).toBe(
      false,
    );
  });
});
