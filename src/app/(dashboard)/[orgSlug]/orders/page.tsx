import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyRow, Pagination, SortHeader, StatusTabs } from "@/components/data/list-controls";
import { SearchInput } from "@/components/data/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OrderStatusBadge } from "@/features/orders/components/order-status-badge";
import { listOrders } from "@/features/orders/queries";
import { orderSortable, orderStatuses } from "@/features/orders/schemas";
import { getOrgSettings } from "@/features/settings/queries";
import { formatOrderNumber } from "@/lib/documents";
import { parseListParams } from "@/lib/list-params";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

export const metadata: Metadata = { title: "Orders · Ledgerly" };

type SP = Record<string, string | string[] | undefined>;

async function OrderTable({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SP>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org } = await requireMembership(orgSlug);
  const list = parseListParams(sp, orderSortable, "-number");
  const statusParam =
    typeof sp.status === "string" && (orderStatuses as readonly string[]).includes(sp.status)
      ? sp.status
      : "all";
  const [{ rows, total }, settings] = await Promise.all([
    listOrders(org.id, { ...list, status: statusParam }),
    getOrgSettings(org.id),
  ]);
  const pathname = `/${orgSlug}/orders`;
  const sortProps = { pathname, searchParams: sp, sort: list.sort };

  return (
    <>
      <StatusTabs
        pathname={pathname}
        searchParams={{ ...sp, status: statusParam === "all" ? undefined : statusParam }}
        current={statusParam === "all" ? "active" : statusParam}
        tabs={[
          { value: "active", label: "All" },
          { value: "draft", label: "Draft" },
          { value: "confirmed", label: "Confirmed" },
          { value: "fulfilled", label: "Fulfilled" },
          { value: "cancelled", label: "Cancelled" },
        ]}
      />
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-muted-foreground border-b text-left">
            <tr>
              <SortHeader label="Order" column="number" {...sortProps} />
              <th className="px-4 py-2 font-medium">Customer</th>
              <th className="hidden px-4 py-2 font-medium sm:table-cell">Status</th>
              <SortHeader
                label="Date"
                column="createdAt"
                className="hidden md:table-cell"
                {...sortProps}
              />
              <SortHeader label="Total" column="total" className="text-right" {...sortProps} />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <EmptyRow colSpan={5}>
                {list.q ? `No orders match "${list.q}".` : "No orders yet."}
              </EmptyRow>
            ) : (
              rows.map((o) => (
                <tr key={o.id} className="hover:bg-muted/40 border-b last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`${pathname}/${o.id}`}
                      className="font-medium tabular-nums hover:underline"
                    >
                      {formatOrderNumber(o.number)}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {o.customerName}
                    <div className="text-muted-foreground text-xs">{o.itemCount} items</div>
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <OrderStatusBadge status={o.status} />
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 md:table-cell">
                    {o.createdAt.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatMoney(o.totalCents, settings.currency)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
      <Pagination
        pathname={pathname}
        searchParams={sp}
        page={list.page}
        pageSize={list.pageSize}
        total={total}
      />
    </>
  );
}

async function NewButton({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { role } = await requireMembership(orgSlug);
  if (!can(role, { order: ["create"] })) return null;
  return (
    <Link href={`/${orgSlug}/orders/new`} className={buttonVariants()}>
      <Plus /> New order
    </Link>
  );
}

export default function Page({ params, searchParams }: PageProps<"/[orgSlug]/orders">) {
  return (
    <>
      <PageHeader
        title="Orders"
        description="Draft, confirm and fulfil sales."
        actions={
          <Suspense>
            <NewButton params={params} />
          </Suspense>
        }
      />
      <Suspense>
        <SearchInput placeholder="Search customer or order number" />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading orders…</p>}>
        <OrderTable params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
