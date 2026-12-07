/**
 * Seeds the public demo: one business with a year of realistic activity.
 * Idempotent: the demo org and its users are deleted and rebuilt each run.
 *
 *   pnpm db:seed            (uses DATABASE_URL, DEMO_EMAIL, DEMO_PASSWORD)
 */
import "dotenv/config";
import { faker } from "@faker-js/faker";
import { hashPassword } from "better-auth/crypto";
import { eq, inArray, like, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";

const {
  account,
  activityLog,
  customer,
  invoice,
  member,
  orderItem,
  organization,
  organizationSettings,
  orgCounter,
  payment,
  product,
  salesOrder,
  stockMovement,
  user,
} = schema;

const DEMO_EMAIL = process.env.DEMO_EMAIL ?? "demo@ledgerly.app";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "ledgerly-demo-2026";
const DEMO_SLUG = "demo";
const TAX_BPS = 750;
const TERMS_DAYS = 14;
const DAY = 86_400_000;

faker.seed(20261207);
const client = postgres(process.env.DATABASE_URL!, { max: 1 });
const db = drizzle(client, { schema, casing: "snake_case" });

const id = () => crypto.randomUUID();
const pick = <T>(xs: readonly T[]) => xs[faker.number.int({ min: 0, max: xs.length - 1 })];
const at = (d: Date, hour = faker.number.int({ min: 8, max: 18 })) =>
  new Date(
    Date.UTC(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate(),
      hour,
      faker.number.int({ min: 0, max: 59 }),
    ),
  );

const catalogue: [string, string, number, number][] = [
  // name, sku, price, cost (in currency units)
  ["Arabica beans 1kg", "COF-ARA-1K", 24, 11],
  ["Espresso blend 1kg", "COF-ESP-1K", 26, 12],
  ["Decaf beans 500g", "COF-DEC-500", 15, 7],
  ["Green tea 100 bags", "TEA-GRN-100", 12, 5],
  ["Earl Grey 100 bags", "TEA-EGR-100", 12, 5],
  ["Oat milk 1L (12 pack)", "MLK-OAT-12", 30, 19],
  ["Paper cups 8oz (500)", "CUP-08-500", 38, 21],
  ["Paper cups 12oz (500)", "CUP-12-500", 44, 25],
  ["Compostable lids (1000)", "LID-CMP-1K", 29, 15],
  ["Stirrers birch (1000)", "STR-BCH-1K", 9, 3],
  ["Napkins 2-ply (2000)", "NAP-2P-2K", 22, 11],
  ["A4 copy paper (5 reams)", "PAP-A4-5R", 27, 16],
  ["Ballpoint pens (50)", "PEN-BP-50", 14, 6],
  ["Sticky notes (24 pads)", "NOT-STK-24", 18, 8],
  ["Desk organiser", "DSK-ORG-01", 32, 14],
  ["Whiteboard markers (12)", "MRK-WB-12", 16, 7],
  ["Hand soap refill 5L", "CLN-SOAP-5L", 21, 9],
  ["Surface cleaner 5L", "CLN-SURF-5L", 19, 8],
  ["Bin liners (200)", "CLN-BIN-200", 17, 7],
  ["Dish sponges (30)", "CLN-SPG-30", 11, 4],
  ["Kettle 1.7L", "APP-KET-17", 49, 26],
  ["Cold brew kit", "COF-CBK-01", 65, 34],
  ["Grinder burr set", "APP-GRD-01", 120, 70],
  ["Mugs stoneware (6)", "MUG-STN-6", 36, 15],
  ["Glass jars (12)", "JAR-GLS-12", 28, 12],
  ["Sugar sticks (1000)", "SUG-STK-1K", 19, 9],
  ["Hot chocolate 1kg", "CHO-HOT-1K", 23, 10],
  ["Chai concentrate 1L", "TEA-CHAI-1L", 18, 8],
];

async function reset() {
  const old = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, DEMO_SLUG));
  if (old.length)
    await db.delete(organization).where(
      inArray(
        organization.id,
        old.map((o) => o.id),
      ),
    );
  await db
    .delete(user)
    .where(or(eq(user.email, DEMO_EMAIL), like(user.email, "%@demo.ledgerly.app")));
}

async function main() {
  const now = new Date();
  await reset();

  // People
  const demoUserId = id();
  const team = [
    { id: demoUserId, name: "Demo Owner", email: DEMO_EMAIL, role: "owner" },
    { id: id(), name: "Amara Okafor", email: "amara@demo.ledgerly.app", role: "admin" },
    { id: id(), name: "Daniel Reyes", email: "daniel@demo.ledgerly.app", role: "manager" },
    { id: id(), name: "Priya Shah", email: "priya@demo.ledgerly.app", role: "staff" },
  ];
  const yearAgo = new Date(now.getTime() - 380 * DAY);
  await db.insert(user).values(
    team.map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      emailVerified: true,
      createdAt: yearAgo,
    })),
  );
  await db.insert(account).values({
    id: id(),
    accountId: demoUserId,
    providerId: "credential",
    userId: demoUserId,
    password: await hashPassword(DEMO_PASSWORD),
  });

  // Organization
  const orgId = id();
  await db
    .insert(organization)
    .values({ id: orgId, name: "Northwind Supplies", slug: DEMO_SLUG, createdAt: yearAgo });
  await db.insert(member).values(
    team.map((t) => ({
      id: id(),
      organizationId: orgId,
      userId: t.id,
      role: t.role,
      createdAt: yearAgo,
    })),
  );
  await db.insert(organizationSettings).values({
    organizationId: orgId,
    currency: "USD",
    taxRateBps: TAX_BPS,
    invoicePrefix: "NW-",
    paymentTermsDays: TERMS_DAYS,
  });
  const staffIds = team.map((t) => t.id);

  // Customers
  const customers = Array.from({ length: 48 }, () => {
    const first = faker.person.firstName();
    const last = faker.person.lastName();
    const company = faker.company.name();
    const created = faker.date.between({ from: yearAgo, to: new Date(now.getTime() - 20 * DAY) });
    return {
      id: id(),
      organizationId: orgId,
      name: `${first} ${last}`,
      company,
      email: faker.internet
        .email({ firstName: first, lastName: last, provider: "example.com" })
        .toLowerCase(),
      phone: faker.phone.number({ style: "international" }),
      address: {
        line1: faker.location.streetAddress(),
        city: faker.location.city(),
        country: faker.location.country(),
      },
      createdAt: created,
      updatedAt: created,
    };
  });
  customers[47].createdAt = customers[47].updatedAt = new Date(now.getTime() - 60 * DAY);
  const archived = customers.slice(45, 47);
  await db.insert(customer).values(
    customers.map((c) => ({
      ...c,
      archivedAt: archived.includes(c) ? new Date(now.getTime() - 30 * DAY) : null,
    })),
  );
  const activeCustomers = customers.slice(0, 45).concat(customers[47]);
  // A few loyal customers buy much more often.
  const weightedCustomers = [
    ...activeCustomers,
    ...activeCustomers.slice(0, 8),
    ...activeCustomers.slice(0, 8),
    ...activeCustomers.slice(0, 4),
  ];

  // Products, with a big opening stock a year ago
  const products = catalogue.map(([name, sku, price, cost], i) => ({
    id: id(),
    organizationId: orgId,
    name,
    sku,
    priceCents: price * 100,
    costCents: cost * 100,
    stockQty: 0,
    lowStockThreshold: i % 5 === 0 ? 15 : 8,
    createdAt: yearAgo,
    updatedAt: yearAgo,
  }));
  const stock = new Map(products.map((p) => [p.id, 0]));
  const movements: (typeof stockMovement.$inferInsert)[] = [];
  const addStock = (
    productId: string,
    qty: number,
    reason: "initial" | "restock",
    when: Date,
    note?: string,
  ) => {
    stock.set(productId, stock.get(productId)! + qty);
    movements.push({
      id: id(),
      organizationId: orgId,
      productId,
      qtyDelta: qty,
      reason,
      note,
      createdBy: team[2].id,
      createdAt: when,
    });
  };
  for (const p of products)
    addStock(p.id, faker.number.int({ min: 60, max: 140 }), "initial", yearAgo);

  // Orders: ~25/month a year ago growing to ~60/month now
  const orders: (typeof salesOrder.$inferInsert)[] = [];
  const items: (typeof orderItem.$inferInsert)[] = [];
  const invoices: (typeof invoice.$inferInsert)[] = [];
  const payments: (typeof payment.$inferInsert)[] = [];
  const logs: (typeof activityLog.$inferInsert)[] = [];
  let orderNo = 0;
  let invoiceNo = 0;
  const log = (
    entityType: string,
    entityId: string,
    action: string,
    summary: string,
    when: Date,
    actor = pick(staffIds),
  ) =>
    logs.push({
      id: id(),
      organizationId: orgId,
      actorId: actor,
      entityType,
      entityId,
      action,
      summary,
      createdAt: when,
    });
  const fmtOrder = (n: number) => `#${String(n).padStart(4, "0")}`;
  const fmtInv = (n: number) => `NW-${String(n).padStart(4, "0")}`;
  const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

  for (let daysAgo = 365; daysAgo >= 0; daysAgo--) {
    const day = new Date(now.getTime() - daysAgo * DAY);
    const weekday = day.getUTCDay();
    if (weekday === 0) continue;
    const growth = 0.8 + (1 - daysAgo / 365) * 1.4; // 0.8 → 2.2 orders/day
    const seasonal = [11, 0].includes(day.getUTCMonth()) ? 1.3 : 1;
    const count = faker.number.int({ min: 0, max: Math.round(growth * seasonal * 3) });

    // Monthly restock on the 1st working day, plus top-ups when low
    if (day.getUTCDate() <= 2 && daysAgo > 3) {
      for (const p of products) {
        if (stock.get(p.id)! < 70)
          addStock(
            p.id,
            faker.number.int({ min: 40, max: 90 }),
            "restock",
            at(day, 9),
            `PO-${faker.number.int({ min: 1000, max: 9999 })}`,
          );
      }
    }

    for (let k = 0; k < count; k++) {
      const created = at(day);
      if (created > now) continue;
      const buyer = pick(weightedCustomers);
      if (buyer.createdAt > created) continue;
      const lineProducts = faker.helpers.arrayElements(
        products,
        faker.number.int({ min: 1, max: 4 }),
      );
      const lines = lineProducts.map((p) => {
        const quantity = faker.number.int({ min: 1, max: p.priceCents > 6000 ? 2 : 8 });
        return {
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          quantity,
          unitPriceCents: p.priceCents,
          lineTotalCents: quantity * p.priceCents,
        };
      });
      const subtotal = lines.reduce((s, l) => s + l.lineTotalCents, 0);
      const tax = Math.round((subtotal * TAX_BPS) / 10_000);
      const orderId = id();
      const number = ++orderNo;
      const actor = pick(staffIds);

      // Status depends on age: recent orders are still in flight.
      let status: "draft" | "confirmed" | "fulfilled" | "cancelled";
      const roll = faker.number.float();
      if (daysAgo <= 1) status = roll < 0.5 ? "draft" : "confirmed";
      else if (daysAgo <= 4)
        status = roll < 0.15 ? "draft" : roll < 0.6 ? "confirmed" : "fulfilled";
      else status = roll < 0.04 ? "cancelled" : "fulfilled";

      const canShip = lines.every((l) => stock.get(l.productId)! >= l.quantity);
      if (status !== "draft" && status !== "cancelled" && !canShip) status = "draft";

      const confirmedAt =
        status === "confirmed" || status === "fulfilled"
          ? new Date(created.getTime() + 2 * 3_600_000)
          : null;
      const fulfilledAt =
        status === "fulfilled"
          ? new Date(created.getTime() + faker.number.int({ min: 1, max: 3 }) * DAY)
          : null;
      orders.push({
        id: orderId,
        organizationId: orgId,
        number,
        customerId: buyer.id,
        status,
        subtotalCents: subtotal,
        taxCents: tax,
        totalCents: subtotal + tax,
        taxRateBps: TAX_BPS,
        confirmedAt,
        fulfilledAt,
        cancelledAt: status === "cancelled" ? new Date(created.getTime() + DAY) : null,
        createdBy: actor,
        createdAt: created,
        updatedAt: fulfilledAt ?? confirmedAt ?? created,
      });
      items.push(...lines.map((l) => ({ id: id(), orderId, ...l })));
      log(
        "order",
        orderId,
        "created",
        `Created order ${fmtOrder(number)} for ${buyer.name}`,
        created,
        actor,
      );

      if (confirmedAt) {
        for (const l of lines) {
          stock.set(l.productId, stock.get(l.productId)! - l.quantity);
          movements.push({
            id: id(),
            organizationId: orgId,
            productId: l.productId,
            qtyDelta: -l.quantity,
            reason: "sale",
            orderId,
            note: `Order ${fmtOrder(number)}`,
            createdBy: actor,
            createdAt: confirmedAt,
          });
        }
        log(
          "order",
          orderId,
          "confirmed",
          `Confirmed order ${fmtOrder(number)}`,
          confirmedAt,
          actor,
        );
        if (fulfilledAt && fulfilledAt <= now)
          log("order", orderId, "fulfilled", `Fulfilled order ${fmtOrder(number)}`, fulfilledAt);

        // Invoice
        const invNo = ++invoiceNo;
        const invoiceId = id();
        const issuedAt = new Date(confirmedAt.getTime() + 3_600_000);
        const dueAt = new Date(issuedAt.getTime() + TERMS_DAYS * DAY);
        const total = subtotal + tax;
        let paid = 0;
        // Pay behaviour: most pay within terms, some late, some partially, some still open.
        const ageDays = (now.getTime() - issuedAt.getTime()) / DAY;
        const payer = faker.number.float();
        // 70% pay within terms, 25% pay late, 5% are slow payers who settle after ~2 months.
        const payDelay =
          payer < 0.7
            ? faker.number.int({ min: 2, max: 13 })
            : payer < 0.95
              ? faker.number.int({ min: 15, max: 35 })
              : faker.number.int({ min: 50, max: 75 });
        const split = faker.number.float() < 0.15;
        if (payDelay < ageDays) {
          if (split) {
            const first = Math.round(total * 0.5);
            const firstAt = new Date(issuedAt.getTime() + Math.max(1, payDelay - 5) * DAY);
            payments.push({
              id: id(),
              organizationId: orgId,
              invoiceId,
              amountCents: first,
              method: "bank_transfer",
              paidAt: firstAt,
              reference: `TRF-${faker.string.numeric(6)}`,
              createdBy: team[1].id,
              createdAt: firstAt,
            });
            paid += first;
            log(
              "payment",
              invoiceId,
              "recorded",
              `Recorded ${usd(first)} on ${fmtInv(invNo)}`,
              firstAt,
              team[1].id,
            );
          }
          const restAt = new Date(issuedAt.getTime() + payDelay * DAY);
          const rest = total - paid;
          payments.push({
            id: id(),
            organizationId: orgId,
            invoiceId,
            amountCents: rest,
            method: pick(["bank_transfer", "bank_transfer", "card", "cash"] as const),
            paidAt: restAt,
            reference: null,
            createdBy: team[1].id,
            createdAt: restAt,
          });
          paid += rest;
          log(
            "payment",
            invoiceId,
            "recorded",
            `Recorded ${usd(rest)} on ${fmtInv(invNo)} (paid in full)`,
            restAt,
            team[1].id,
          );
        } else if (split && ageDays > 5) {
          const first = Math.round(total * 0.4);
          const firstAt = new Date(issuedAt.getTime() + 3 * DAY);
          payments.push({
            id: id(),
            organizationId: orgId,
            invoiceId,
            amountCents: first,
            method: "card",
            paidAt: firstAt,
            reference: null,
            createdBy: team[1].id,
            createdAt: firstAt,
          });
          paid += first;
          log(
            "payment",
            invoiceId,
            "recorded",
            `Recorded ${usd(first)} on ${fmtInv(invNo)}`,
            firstAt,
            team[1].id,
          );
        }
        invoices.push({
          id: invoiceId,
          organizationId: orgId,
          number: invNo,
          orderId,
          customerId: buyer.id,
          status: paid === total ? "paid" : "open",
          issuedAt,
          dueAt,
          subtotalCents: subtotal,
          taxCents: tax,
          totalCents: total,
          amountPaidCents: paid,
          createdAt: issuedAt,
          updatedAt: issuedAt,
        });
        log(
          "invoice",
          invoiceId,
          "created",
          `Issued invoice ${fmtInv(invNo)} for order ${fmtOrder(number)}`,
          issuedAt,
          team[1].id,
        );
      }
    }
  }

  // Leave a handful of products low or out of stock so the dashboard has something to flag.
  for (const p of products.slice(-4)) {
    const s = stock.get(p.id)!;
    const target = faker.number.int({ min: 0, max: 4 });
    if (s > target) {
      movements.push({
        id: id(),
        organizationId: orgId,
        productId: p.id,
        qtyDelta: target - s,
        reason: "adjustment",
        note: "Stock count",
        createdBy: team[2].id,
        createdAt: new Date(now.getTime() - 2 * DAY),
      });
      stock.set(p.id, target);
    }
  }
  for (const p of products) p.stockQty = stock.get(p.id)!;

  // Write everything in dependency order, in chunks.
  const chunk = async <T>(rows: T[], insert: (part: T[]) => Promise<unknown>) => {
    for (let i = 0; i < rows.length; i += 500) await insert(rows.slice(i, i + 500));
  };
  await db.transaction(async (tx) => {
    await tx.insert(product).values(products);
    await chunk(orders, (part) => tx.insert(salesOrder).values(part));
    await chunk(items, (part) => tx.insert(orderItem).values(part));
    await chunk(movements, (part) => tx.insert(stockMovement).values(part));
    await chunk(invoices, (part) => tx.insert(invoice).values(part));
    await chunk(payments, (part) => tx.insert(payment).values(part));
    await chunk(logs, (part) => tx.insert(activityLog).values(part));
    await tx.insert(orgCounter).values([
      { organizationId: orgId, kind: "order", value: orderNo },
      { organizationId: orgId, kind: "invoice", value: invoiceNo },
    ]);
  });

  console.log(
    `Seeded "${DEMO_SLUG}": ${customers.length} customers, ${products.length} products, ${orders.length} orders, ` +
      `${invoices.length} invoices, ${payments.length} payments. Sign in as ${DEMO_EMAIL}.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => client.end());
