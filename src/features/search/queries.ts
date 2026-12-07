import "server-only";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { customer, invoice, product, salesOrder } from "@/db/schema";
import { getOrgSettings } from "@/features/settings/queries";
import { formatInvoiceNumber, formatOrderNumber } from "@/lib/documents";
import { likePattern } from "@/lib/list-params";

export type SearchHit = {
  kind: "customer" | "product" | "order" | "invoice";
  id: string;
  title: string;
  detail: string | null;
  href: string;
};

/** Quick search across the main records for the command menu. Five hits per kind. */
export async function searchOrg(
  org: { id: string; slug: string },
  rawQuery: string,
): Promise<SearchHit[]> {
  const q = rawQuery.trim().slice(0, 100);
  if (!q) return [];
  const p = likePattern(q);
  const digits = q.replace(/^\D+/, "");
  const num = /^\d{1,9}$/.test(digits) ? Number(digits) : null;
  const base = `/${org.slug}`;

  const [customers, products, orders, invoices, settings] = await Promise.all([
    db
      .select({ id: customer.id, name: customer.name, email: customer.email })
      .from(customer)
      .where(
        and(
          eq(customer.organizationId, org.id),
          or(ilike(customer.name, p), ilike(customer.email, p), ilike(customer.company, p)),
        ),
      )
      .orderBy(customer.name)
      .limit(5),
    db
      .select({ id: product.id, name: product.name, sku: product.sku })
      .from(product)
      .where(
        and(eq(product.organizationId, org.id), or(ilike(product.name, p), ilike(product.sku, p))),
      )
      .orderBy(product.name)
      .limit(5),
    num === null
      ? []
      : db
          .select({ id: salesOrder.id, number: salesOrder.number, customer: customer.name })
          .from(salesOrder)
          .innerJoin(customer, eq(customer.id, salesOrder.customerId))
          .where(and(eq(salesOrder.organizationId, org.id), eq(salesOrder.number, num)))
          .orderBy(desc(salesOrder.number))
          .limit(5),
    num === null
      ? []
      : db
          .select({ id: invoice.id, number: invoice.number, customer: customer.name })
          .from(invoice)
          .innerJoin(customer, eq(customer.id, invoice.customerId))
          .where(and(eq(invoice.organizationId, org.id), eq(invoice.number, num)))
          .limit(5),
    getOrgSettings(org.id),
  ]);

  return [
    ...customers.map((c) => ({
      kind: "customer" as const,
      id: c.id,
      title: c.name,
      detail: c.email,
      href: `${base}/customers/${c.id}`,
    })),
    ...products.map((x) => ({
      kind: "product" as const,
      id: x.id,
      title: x.name,
      detail: x.sku,
      href: `${base}/products/${x.id}`,
    })),
    ...orders.map((o) => ({
      kind: "order" as const,
      id: o.id,
      title: `Order ${formatOrderNumber(o.number)}`,
      detail: o.customer,
      href: `${base}/orders/${o.id}`,
    })),
    ...invoices.map((i) => ({
      kind: "invoice" as const,
      id: i.id,
      title: `Invoice ${formatInvoiceNumber(i.number, settings.invoicePrefix)}`,
      detail: i.customer,
      href: `${base}/invoices/${i.id}`,
    })),
  ];
}
