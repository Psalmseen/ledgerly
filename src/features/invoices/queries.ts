import "server-only";
import { and, asc, count, desc, eq, gte, ilike, lt, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { customer, invoice, orderItem, payment, salesOrder, user } from "@/db/schema";
import { likePattern, PAGE_SIZE } from "@/lib/list-params";
import type { invoiceSortable } from "./schemas";

type Params = {
  q: string;
  filter: string;
  offset: number;
  pageSize: number;
  sort: { key: (typeof invoiceSortable)[number]; desc: boolean };
};

const sortColumns = {
  number: invoice.number,
  issuedAt: invoice.issuedAt,
  dueAt: invoice.dueAt,
  total: invoice.totalCents,
};

export async function listInvoices(organizationId: string, params: Params, now = new Date()) {
  const filters: (SQL | undefined)[] = [eq(invoice.organizationId, organizationId)];
  if (params.filter === "open") filters.push(eq(invoice.status, "open"), gte(invoice.dueAt, now));
  if (params.filter === "overdue") filters.push(eq(invoice.status, "open"), lt(invoice.dueAt, now));
  if (params.filter === "paid") filters.push(eq(invoice.status, "paid"));
  if (params.filter === "void") filters.push(eq(invoice.status, "void"));
  if (params.q) {
    const digits = params.q.replace(/^\D+/, "");
    filters.push(
      or(
        ilike(customer.name, likePattern(params.q)),
        /^\d+$/.test(digits) ? eq(invoice.number, Number(digits)) : undefined,
      ),
    );
  }
  const where = and(...filters);
  const column = sortColumns[params.sort.key];

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: invoice.id,
        number: invoice.number,
        status: invoice.status,
        issuedAt: invoice.issuedAt,
        dueAt: invoice.dueAt,
        totalCents: invoice.totalCents,
        amountPaidCents: invoice.amountPaidCents,
        customerName: customer.name,
      })
      .from(invoice)
      .innerJoin(customer, eq(invoice.customerId, customer.id))
      .where(where)
      .orderBy(params.sort.desc ? desc(column) : asc(column), desc(invoice.number))
      .limit(params.pageSize)
      .offset(params.offset),
    db
      .select({ total: count() })
      .from(invoice)
      .innerJoin(customer, eq(invoice.customerId, customer.id))
      .where(where),
  ]);
  return { rows, total };
}

export async function getInvoice(organizationId: string, id: string) {
  const [row] = await db
    .select({
      invoice,
      orderNumber: salesOrder.number,
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        company: customer.company,
        address: customer.address,
      },
    })
    .from(invoice)
    .innerJoin(salesOrder, eq(invoice.orderId, salesOrder.id))
    .innerJoin(customer, eq(invoice.customerId, customer.id))
    .where(and(eq(invoice.organizationId, organizationId), eq(invoice.id, id)))
    .limit(1);
  if (!row) return null;

  const [items, payments] = await Promise.all([
    db
      .select({
        id: orderItem.id,
        productName: orderItem.productName,
        sku: orderItem.sku,
        quantity: orderItem.quantity,
        unitPriceCents: orderItem.unitPriceCents,
        lineTotalCents: orderItem.lineTotalCents,
      })
      .from(orderItem)
      .where(eq(orderItem.orderId, row.invoice.orderId))
      .orderBy(asc(orderItem.productName)),
    db
      .select({
        id: payment.id,
        amountCents: payment.amountCents,
        method: payment.method,
        paidAt: payment.paidAt,
        reference: payment.reference,
        byName: user.name,
      })
      .from(payment)
      .leftJoin(user, eq(payment.createdBy, user.id))
      .where(eq(payment.invoiceId, id))
      .orderBy(asc(payment.paidAt), asc(payment.createdAt)),
  ]);

  return { ...row.invoice, orderNumber: row.orderNumber, customer: row.customer, items, payments };
}

export async function listCustomerInvoices(organizationId: string, customerId: string) {
  return db
    .select({
      id: invoice.id,
      number: invoice.number,
      status: invoice.status,
      dueAt: invoice.dueAt,
      totalCents: invoice.totalCents,
      amountPaidCents: invoice.amountPaidCents,
    })
    .from(invoice)
    .where(and(eq(invoice.organizationId, organizationId), eq(invoice.customerId, customerId)))
    .orderBy(desc(invoice.issuedAt))
    .limit(PAGE_SIZE);
}

/** Outstanding balance for a customer across open invoices. */
export async function customerBalance(organizationId: string, customerId: string) {
  const [row] = await db
    .select({
      balance: sql<number>`coalesce(sum(${invoice.totalCents} - ${invoice.amountPaidCents}), 0)::int`,
    })
    .from(invoice)
    .where(
      and(
        eq(invoice.organizationId, organizationId),
        eq(invoice.customerId, customerId),
        eq(invoice.status, "open"),
      ),
    );
  return row.balance;
}
