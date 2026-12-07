import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { createFixtures } from "../support/fixtures";

let currentUser: { id: string; name: string; email: string } | null = null;
vi.mock("@/lib/session", () => ({
  getSession: async () => (currentUser ? { user: currentUser, session: {} } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { db } = await import("@/db");
const { organization, product } = await import("@/db/schema");
const { createCustomer } = await import("@/features/customers/actions");
const { createProduct } = await import("@/features/products/actions");
const { confirmOrder, createOrder } = await import("@/features/orders/actions");
const { createInvoiceFromOrder, recordPayment } = await import("@/features/invoices/actions");

const fx = createFixtures();
afterAll(fx.cleanup);

describe("referential integrity", () => {
  it("protects history rows but lets a whole organization be deleted", async () => {
    const owner = await fx.makeUser("owner");
    const org = await fx.makeOrg("deleteme");
    await fx.addMember(org.id, owner.id, "owner");
    currentUser = owner;
    const unwrap = <T>(r: { ok: true; data: T } | { ok: false; error: string }) => {
      if (!r.ok) throw new Error(r.error);
      return r.data;
    };
    const c = unwrap(await createCustomer(org.slug, { name: "C" }));
    const p = unwrap(
      await createProduct(org.slug, {
        name: "P",
        sku: "P",
        price: "5",
        cost: "1",
        lowStockThreshold: "0",
        openingStock: "3",
      }),
    );
    const o = unwrap(
      await createOrder(org.slug, { customerId: c.id, lines: [{ productId: p.id, quantity: 1 }] }),
    );
    unwrap(await confirmOrder(org.slug, { orderId: o.id }));
    const inv = unwrap(await createInvoiceFromOrder(org.slug, { orderId: o.id }));
    unwrap(
      await recordPayment(org.slug, {
        invoiceId: inv.id,
        amount: "1",
        method: "cash",
        paidOn: new Date().toISOString().slice(0, 10),
      }),
    );

    await expect(db.delete(product).where(eq(product.id, p.id))).rejects.toThrow();
    await db.delete(organization).where(eq(organization.id, org.id));
    expect(await db.select().from(product).where(eq(product.id, p.id))).toHaveLength(0);
  });
});
