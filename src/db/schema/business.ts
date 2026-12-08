import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization, user } from "./auth";
import { timestamps } from "./columns";
import { purchaseOrder } from "./purchasing";
import { salesOrder } from "./sales";

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const orgId = () =>
  text()
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

export type Address = {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
};

export const customer = pgTable(
  "customer",
  {
    id: id(),
    organizationId: orgId(),
    name: text().notNull(),
    email: text(),
    phone: text(),
    company: text(),
    address: jsonb().$type<Address>(),
    notes: text(),
    archivedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("customer_org_created_idx").on(t.organizationId, t.createdAt),
    index("customer_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
    index("customer_email_trgm_idx").using("gin", sql`${t.email} gin_trgm_ops`),
    uniqueIndex("customer_org_email_uidx")
      .on(t.organizationId, sql`lower(${t.email})`)
      .where(sql`${t.email} is not null`),
  ],
);

export const product = pgTable(
  "product",
  {
    id: id(),
    organizationId: orgId(),
    sku: text().notNull(),
    name: text().notNull(),
    description: text(),
    priceCents: integer().notNull(),
    costCents: integer().notNull().default(0),
    stockQty: integer().notNull().default(0),
    lowStockThreshold: integer().notNull().default(5),
    archivedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("product_org_sku_uidx").on(t.organizationId, sql`lower(${t.sku})`),
    index("product_org_created_idx").on(t.organizationId, t.createdAt),
    index("product_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
    check("product_price_nonneg", sql`${t.priceCents} >= 0`),
    check("product_cost_nonneg", sql`${t.costCents} >= 0`),
    check("product_stock_nonneg", sql`${t.stockQty} >= 0`),
    check("product_threshold_nonneg", sql`${t.lowStockThreshold} >= 0`),
  ],
);

export const stockReason = pgEnum("stock_reason", [
  "initial",
  "restock",
  "adjustment",
  "damage",
  "sale",
  "return",
  "cancellation",
  "purchase",
]);

/** Append-only ledger; product.stock_qty is updated in the same transaction. */
export const stockMovement = pgTable(
  "stock_movement",
  {
    id: id(),
    organizationId: orgId(),
    productId: text()
      .notNull()
      .references(() => product.id), // no action: products with history are archived, not deleted
    qtyDelta: integer().notNull(),
    reason: stockReason().notNull(),
    note: text(),
    orderId: text().references((): AnyPgColumn => salesOrder.id),
    purchaseOrderId: text().references((): AnyPgColumn => purchaseOrder.id),
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("stock_movement_product_idx").on(t.productId, t.createdAt),
    check("stock_movement_nonzero", sql`${t.qtyDelta} <> 0`),
  ],
);

export const activityLog = pgTable(
  "activity_log",
  {
    id: id(),
    organizationId: orgId(),
    actorId: text().references(() => user.id, { onDelete: "set null" }),
    entityType: text().notNull(),
    entityId: text().notNull(),
    action: text().notNull(),
    summary: text().notNull(),
    diff: jsonb().$type<Record<string, { from: unknown; to: unknown }>>(),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("activity_org_created_idx").on(t.organizationId, t.createdAt),
    index("activity_entity_idx").on(t.entityType, t.entityId),
  ],
);
