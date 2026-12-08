CREATE TYPE "public"."bill_status" AS ENUM('unpaid', 'paid', 'void');--> statement-breakpoint
CREATE TYPE "public"."expense_category" AS ENUM('inventory', 'rent', 'payroll', 'utilities', 'marketing', 'software', 'shipping', 'professional', 'other');--> statement-breakpoint
CREATE TYPE "public"."purchase_status" AS ENUM('ordered', 'received', 'cancelled');--> statement-breakpoint
ALTER TYPE "public"."stock_reason" ADD VALUE 'purchase';--> statement-breakpoint
CREATE TABLE "bill" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"supplier_id" text,
	"purchase_order_id" text,
	"category" "expense_category" NOT NULL,
	"description" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"incurred_at" timestamp with time zone NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"status" "bill_status" DEFAULT 'unpaid' NOT NULL,
	"paid_at" timestamp with time zone,
	"paid_method" "payment_method",
	"reference" text,
	"voided_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bill_amount_pos" CHECK ("bill"."amount_cents" > 0),
	CONSTRAINT "bill_paid_consistent" CHECK (("bill"."status" = 'paid') = ("bill"."paid_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "purchase_item" (
	"id" text PRIMARY KEY NOT NULL,
	"purchase_order_id" text NOT NULL,
	"product_id" text NOT NULL,
	"product_name" text NOT NULL,
	"sku" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_cost_cents" integer NOT NULL,
	"line_total_cents" integer NOT NULL,
	CONSTRAINT "purchase_item_qty_pos" CHECK ("purchase_item"."quantity" > 0),
	CONSTRAINT "purchase_item_cost_nonneg" CHECK ("purchase_item"."unit_cost_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "purchase_order" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"number" integer NOT NULL,
	"supplier_id" text NOT NULL,
	"status" "purchase_status" DEFAULT 'ordered' NOT NULL,
	"total_cents" integer NOT NULL,
	"notes" text,
	"expected_at" timestamp with time zone,
	"received_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_total_nonneg" CHECK ("purchase_order"."total_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "supplier" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"contact_name" text,
	"email" text,
	"phone" text,
	"notes" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stock_movement" ADD COLUMN "purchase_order_id" text;--> statement-breakpoint
ALTER TABLE "order_item" ADD COLUMN "unit_cost_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bill" ADD CONSTRAINT "bill_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill" ADD CONSTRAINT "bill_supplier_id_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill" ADD CONSTRAINT "bill_purchase_order_id_purchase_order_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_order"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill" ADD CONSTRAINT "bill_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_item" ADD CONSTRAINT "purchase_item_purchase_order_id_purchase_order_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_item" ADD CONSTRAINT "purchase_item_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_supplier_id_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bill_org_incurred_idx" ON "bill" USING btree ("organization_id","incurred_at");--> statement-breakpoint
CREATE INDEX "bill_org_status_idx" ON "bill" USING btree ("organization_id","status","due_at");--> statement-breakpoint
CREATE INDEX "bill_supplier_idx" ON "bill" USING btree ("supplier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bill_purchase_uidx" ON "bill" USING btree ("purchase_order_id") WHERE "bill"."purchase_order_id" is not null;--> statement-breakpoint
CREATE INDEX "purchase_item_po_idx" ON "purchase_item" USING btree ("purchase_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_org_number_uidx" ON "purchase_order" USING btree ("organization_id","number");--> statement-breakpoint
CREATE INDEX "purchase_org_status_idx" ON "purchase_order" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "purchase_supplier_idx" ON "purchase_order" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "supplier_org_name_idx" ON "supplier" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_org_name_uidx" ON "supplier" USING btree ("organization_id",lower("name"));--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_purchase_order_id_purchase_order_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_order"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Hand-written: same rule as 0003. History FKs are deferred so deleting an
-- organization can cascade through them, while single deletes still fail.
ALTER TABLE "bill" ALTER CONSTRAINT "bill_supplier_id_supplier_id_fk" DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "bill" ALTER CONSTRAINT "bill_purchase_order_id_purchase_order_id_fk" DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "purchase_item" ALTER CONSTRAINT "purchase_item_product_id_product_id_fk" DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "purchase_order" ALTER CONSTRAINT "purchase_order_supplier_id_supplier_id_fk" DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "stock_movement" ALTER CONSTRAINT "stock_movement_purchase_order_id_purchase_order_id_fk" DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
-- Backfill: existing sales take the product's current cost.
UPDATE "order_item" SET "unit_cost_cents" = "product"."cost_cents" FROM "product" WHERE "product"."id" = "order_item"."product_id";
