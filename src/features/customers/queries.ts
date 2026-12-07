import "server-only";
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { customer } from "@/db/schema";
import { likePattern, type ListParams } from "@/lib/list-params";
import type { customerSortable } from "./schemas";

type Params = ListParams & { sort: { key: (typeof customerSortable)[number]; desc: boolean } };

const sortColumns = { name: customer.name, email: customer.email, createdAt: customer.createdAt };

export async function listCustomers(organizationId: string, params: Params) {
  const filters: (SQL | undefined)[] = [eq(customer.organizationId, organizationId)];
  if (params.status === "active") filters.push(isNull(customer.archivedAt));
  if (params.status === "archived") filters.push(isNotNull(customer.archivedAt));
  if (params.q) {
    const p = likePattern(params.q);
    filters.push(
      or(
        ilike(customer.name, p),
        ilike(customer.email, p),
        ilike(customer.company, p),
        ilike(customer.phone, p),
      ),
    );
  }
  const where = and(...filters);
  const column = sortColumns[params.sort.key];

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        company: customer.company,
        archivedAt: customer.archivedAt,
        createdAt: customer.createdAt,
      })
      .from(customer)
      .where(where)
      .orderBy(params.sort.desc ? desc(column) : asc(column), asc(customer.id))
      .limit(params.pageSize)
      .offset(params.offset),
    db.select({ total: count() }).from(customer).where(where),
  ]);

  return { rows, total };
}

export async function getCustomer(organizationId: string, id: string) {
  const [row] = await db
    .select()
    .from(customer)
    .where(and(eq(customer.organizationId, organizationId), eq(customer.id, id)))
    .limit(1);
  return row ?? null;
}
