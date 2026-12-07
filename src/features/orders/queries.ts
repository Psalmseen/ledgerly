import "server-only";
import { and, asc, count, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { customer, invoice, orderItem, product, salesOrder } from "@/db/schema";
import { likePattern, PAGE_SIZE } from "@/lib/list-params";
import { orderStatuses, type orderSortable } from "./schemas";

type Params = {
  q: string;
  status: string;
  page: number;
  offset: number;
  pageSize: number;
  sort: { key: (typeof orderSortable)[number]; desc: boolean };
};

const sortColumns = {
  number: salesOrder.number,
  createdAt: salesOrder.createdAt,
  total: salesOrder.totalCents,
};

export async function listOrders(organizationId: string, params: Params) {
  const filters: (SQL | undefined)[] = [eq(salesOrder.organizationId, organizationId)];
  if ((orderStatuses as readonly string[]).includes(params.status)) {
    filters.push(eq(salesOrder.status, params.status as (typeof orderStatuses)[number]));
  }
  if (params.q) {
    const digits = params.q.replace(/^#/, "");
    filters.push(
      or(
        ilike(customer.name, likePattern(params.q)),
        /^\d+$/.test(digits) ? eq(salesOrder.number, Number(digits)) : undefined,
      ),
    );
  }
  const where = and(...filters);
  const column = sortColumns[params.sort.key];

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: salesOrder.id,
        number: salesOrder.number,
        status: salesOrder.status,
        totalCents: salesOrder.totalCents,
        createdAt: salesOrder.createdAt,
        customerName: customer.name,
        itemCount: sql<number>`(select coalesce(sum(${orderItem.quantity}), 0)::int from ${orderItem} where ${orderItem.orderId} = ${salesOrder.id})`,
      })
      .from(salesOrder)
      .innerJoin(customer, eq(salesOrder.customerId, customer.id))
      .where(where)
      .orderBy(params.sort.desc ? desc(column) : asc(column), desc(salesOrder.number))
      .limit(params.pageSize)
      .offset(params.offset),
    db
      .select({ total: count() })
      .from(salesOrder)
      .innerJoin(customer, eq(salesOrder.customerId, customer.id))
      .where(where),
  ]);
  return { rows, total };
}

export async function getOrder(organizationId: string, id: string) {
  const [order] = await db
    .select({
      order: salesOrder,
      customer: { id: customer.id, name: customer.name, email: customer.email },
    })
    .from(salesOrder)
    .innerJoin(customer, eq(salesOrder.customerId, customer.id))
    .where(and(eq(salesOrder.organizationId, organizationId), eq(salesOrder.id, id)))
    .limit(1);
  if (!order) return null;

  const [items, [liveInvoice]] = await Promise.all([
    db
      .select({
        id: orderItem.id,
        productId: orderItem.productId,
        productName: orderItem.productName,
        sku: orderItem.sku,
        quantity: orderItem.quantity,
        unitPriceCents: orderItem.unitPriceCents,
        lineTotalCents: orderItem.lineTotalCents,
        inStock: product.stockQty,
      })
      .from(orderItem)
      .innerJoin(product, eq(orderItem.productId, product.id))
      .where(eq(orderItem.orderId, id))
      .orderBy(asc(orderItem.productName)),
    db
      .select({ id: invoice.id, number: invoice.number, status: invoice.status })
      .from(invoice)
      .where(and(eq(invoice.orderId, id), sql`${invoice.status} <> 'void'`))
      .limit(1),
  ]);

  return { ...order.order, customer: order.customer, items, invoice: liveInvoice ?? null };
}

/** Options for the new-order form. */
export async function getOrderFormOptions(organizationId: string) {
  const [customers, products] = await Promise.all([
    db
      .select({ id: customer.id, name: customer.name, company: customer.company })
      .from(customer)
      .where(and(eq(customer.organizationId, organizationId), isNull(customer.archivedAt)))
      .orderBy(asc(customer.name))
      .limit(500),
    db
      .select({
        id: product.id,
        name: product.name,
        sku: product.sku,
        priceCents: product.priceCents,
        stockQty: product.stockQty,
      })
      .from(product)
      .where(and(eq(product.organizationId, organizationId), isNull(product.archivedAt)))
      .orderBy(asc(product.name))
      .limit(500),
  ]);
  return { customers, products };
}

export async function listCustomerOrders(organizationId: string, customerId: string) {
  return db
    .select({
      id: salesOrder.id,
      number: salesOrder.number,
      status: salesOrder.status,
      totalCents: salesOrder.totalCents,
      createdAt: salesOrder.createdAt,
    })
    .from(salesOrder)
    .where(
      and(eq(salesOrder.organizationId, organizationId), eq(salesOrder.customerId, customerId)),
    )
    .orderBy(desc(salesOrder.createdAt))
    .limit(PAGE_SIZE);
}
