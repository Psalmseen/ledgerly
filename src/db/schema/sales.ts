import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization, user } from "./auth";
import { customer, product } from "./business";
import { timestamps } from "./columns";

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const orgId = () =>
  text()
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

/** Per-organization business settings (edited from the Settings page in Phase 4). */
export const organizationSettings = pgTable(
  "organization_settings",
  {
    organizationId: text()
      .primaryKey()
      .references(() => organization.id, { onDelete: "cascade" }),
    currency: text().notNull().default("USD"),
    taxRateBps: integer().notNull().default(0),
    invoicePrefix: text().notNull().default("INV-"),
    paymentTermsDays: integer().notNull().default(14),
    ...timestamps,
  },
  (t) => [
    check("settings_tax_range", sql`${t.taxRateBps} between 0 and 10000`),
    check("settings_terms_range", sql`${t.paymentTermsDays} between 0 and 365`),
  ],
);

/** Gap-free running numbers per organization (orders, invoices, purchases). */
export const orgCounter = pgTable(
  "org_counter",
  {
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    value: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.kind] })],
);

export const orderStatus = pgEnum("order_status", ["draft", "confirmed", "fulfilled", "cancelled"]);

export const salesOrder = pgTable(
  "sales_order",
  {
    id: id(),
    organizationId: orgId(),
    number: integer().notNull(),
    customerId: text()
      .notNull()
      .references(() => customer.id),
    status: orderStatus().notNull().default("draft"),
    subtotalCents: integer().notNull(),
    taxCents: integer().notNull(),
    totalCents: integer().notNull(),
    taxRateBps: integer().notNull(),
    notes: text(),
    confirmedAt: timestamp({ withTimezone: true }),
    fulfilledAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("order_org_number_uidx").on(t.organizationId, t.number),
    index("order_org_status_idx").on(t.organizationId, t.status, t.createdAt),
    index("order_customer_idx").on(t.customerId),
    check(
      "order_totals_nonneg",
      sql`${t.subtotalCents} >= 0 and ${t.taxCents} >= 0 and ${t.totalCents} >= 0`,
    ),
  ],
);

export const orderItem = pgTable(
  "order_item",
  {
    id: id(),
    orderId: text()
      .notNull()
      .references(() => salesOrder.id, { onDelete: "cascade" }),
    productId: text()
      .notNull()
      .references(() => product.id),
    // Snapshots, so past orders don't change when a product is edited.
    productName: text().notNull(),
    sku: text().notNull(),
    quantity: integer().notNull(),
    unitPriceCents: integer().notNull(),
    lineTotalCents: integer().notNull(),
    // Product cost when the order was confirmed, for cost of goods sold.
    unitCostCents: integer().notNull().default(0),
  },
  (t) => [
    index("order_item_order_idx").on(t.orderId),
    index("order_item_product_idx").on(t.productId),
    check("order_item_qty_pos", sql`${t.quantity} > 0`),
    check("order_item_price_nonneg", sql`${t.unitPriceCents} >= 0`),
  ],
);

export const invoiceStatus = pgEnum("invoice_status", ["open", "paid", "void"]);

export const invoice = pgTable(
  "invoice",
  {
    id: id(),
    organizationId: orgId(),
    number: integer().notNull(),
    orderId: text()
      .notNull()
      .references(() => salesOrder.id),
    customerId: text()
      .notNull()
      .references(() => customer.id),
    status: invoiceStatus().notNull().default("open"),
    issuedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    dueAt: timestamp({ withTimezone: true }).notNull(),
    subtotalCents: integer().notNull(),
    taxCents: integer().notNull(),
    totalCents: integer().notNull(),
    amountPaidCents: integer().notNull().default(0),
    voidedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("invoice_org_number_uidx").on(t.organizationId, t.number),
    // One live invoice per order; a voided one can be re-issued.
    uniqueIndex("invoice_order_live_uidx")
      .on(t.orderId)
      .where(sql`${t.status} <> 'void'`),
    index("invoice_org_status_idx").on(t.organizationId, t.status, t.dueAt),
    index("invoice_customer_idx").on(t.customerId),
    check(
      "invoice_paid_range",
      sql`${t.amountPaidCents} >= 0 and ${t.amountPaidCents} <= ${t.totalCents}`,
    ),
  ],
);

export const paymentMethod = pgEnum("payment_method", ["cash", "card", "bank_transfer", "other"]);

export const payment = pgTable(
  "payment",
  {
    id: id(),
    organizationId: orgId(),
    invoiceId: text()
      .notNull()
      .references(() => invoice.id),
    amountCents: integer().notNull(),
    method: paymentMethod().notNull(),
    paidAt: timestamp({ withTimezone: true }).notNull(),
    reference: text(),
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("payment_invoice_idx").on(t.invoiceId),
    index("payment_org_paid_idx").on(t.organizationId, t.paidAt),
    check("payment_amount_pos", sql`${t.amountCents} > 0`),
  ],
);
