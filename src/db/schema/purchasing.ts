import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization, user } from "./auth";
import { product } from "./business";
import { timestamps } from "./columns";
import { paymentMethod } from "./sales";

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const orgId = () =>
  text()
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

export const supplier = pgTable(
  "supplier",
  {
    id: id(),
    organizationId: orgId(),
    name: text().notNull(),
    contactName: text(),
    email: text(),
    phone: text(),
    notes: text(),
    archivedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("supplier_org_name_idx").on(t.organizationId, t.name),
    uniqueIndex("supplier_org_name_uidx").on(t.organizationId, sql`lower(${t.name})`),
  ],
);

export const purchaseStatus = pgEnum("purchase_status", ["ordered", "received", "cancelled"]);

/** Stock bought from a supplier. Receiving it adds stock and raises a bill. */
export const purchaseOrder = pgTable(
  "purchase_order",
  {
    id: id(),
    organizationId: orgId(),
    number: integer().notNull(),
    supplierId: text()
      .notNull()
      .references(() => supplier.id),
    status: purchaseStatus().notNull().default("ordered"),
    totalCents: integer().notNull(),
    notes: text(),
    expectedAt: timestamp({ withTimezone: true }),
    receivedAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("purchase_org_number_uidx").on(t.organizationId, t.number),
    index("purchase_org_status_idx").on(t.organizationId, t.status, t.createdAt),
    index("purchase_supplier_idx").on(t.supplierId),
    check("purchase_total_nonneg", sql`${t.totalCents} >= 0`),
  ],
);

export const purchaseItem = pgTable(
  "purchase_item",
  {
    id: id(),
    purchaseOrderId: text()
      .notNull()
      .references(() => purchaseOrder.id, { onDelete: "cascade" }),
    productId: text()
      .notNull()
      .references(() => product.id),
    productName: text().notNull(),
    sku: text().notNull(),
    quantity: integer().notNull(),
    unitCostCents: integer().notNull(),
    lineTotalCents: integer().notNull(),
  },
  (t) => [
    index("purchase_item_po_idx").on(t.purchaseOrderId),
    check("purchase_item_qty_pos", sql`${t.quantity} > 0`),
    check("purchase_item_cost_nonneg", sql`${t.unitCostCents} >= 0`),
  ],
);

export const expenseCategory = pgEnum("expense_category", [
  "inventory",
  "rent",
  "payroll",
  "utilities",
  "marketing",
  "software",
  "shipping",
  "professional",
  "other",
]);

export const billStatus = pgEnum("bill_status", ["unpaid", "paid", "void"]);

/**
 * Money going out: a supplier bill or any other business expense.
 * Inventory bills come from received purchase orders; they are not counted as
 * expenses in profit and loss, because that stock is expensed as cost of goods
 * when it sells.
 */
export const bill = pgTable(
  "bill",
  {
    id: id(),
    organizationId: orgId(),
    supplierId: text().references(() => supplier.id),
    purchaseOrderId: text().references((): AnyPgColumn => purchaseOrder.id),
    category: expenseCategory().notNull(),
    description: text().notNull(),
    amountCents: integer().notNull(),
    incurredAt: timestamp({ withTimezone: true }).notNull(),
    dueAt: timestamp({ withTimezone: true }).notNull(),
    status: billStatus().notNull().default("unpaid"),
    paidAt: timestamp({ withTimezone: true }),
    paidMethod: paymentMethod(),
    reference: text(),
    voidedAt: timestamp({ withTimezone: true }),
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    index("bill_org_incurred_idx").on(t.organizationId, t.incurredAt),
    index("bill_org_status_idx").on(t.organizationId, t.status, t.dueAt),
    index("bill_supplier_idx").on(t.supplierId),
    uniqueIndex("bill_purchase_uidx")
      .on(t.purchaseOrderId)
      .where(sql`${t.purchaseOrderId} is not null`),
    check("bill_amount_pos", sql`${t.amountCents} > 0`),
    check("bill_paid_consistent", sql`(${t.status} = 'paid') = (${t.paidAt} is not null)`),
  ],
);
