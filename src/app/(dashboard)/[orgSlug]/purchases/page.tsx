import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyRow, Pagination, SortHeader, StatusTabs } from "@/components/data/list-controls";
import { SearchInput } from "@/components/data/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PurchaseStatusBadge } from "@/features/purchases/components/purchase-status-badge";
import { listPurchases } from "@/features/purchases/queries";
import { purchaseSortable, purchaseStatuses } from "@/features/purchases/schemas";
import { getOrgSettings } from "@/features/settings/queries";
import { formatPurchaseNumber } from "@/lib/documents";
import { parseListParams } from "@/lib/list-params";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireFinance } from "@/lib/session";

export const metadata: Metadata = { title: "Purchases · Ledgerly" };

type SP = Record<string, string | string[] | undefined>;
const date = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function PurchaseTable({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SP>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org } = await requireFinance(orgSlug);
  const list = parseListParams(sp, purchaseSortable, "-number");
  const filter =
    typeof sp.status === "string" && (purchaseStatuses as readonly string[]).includes(sp.status)
      ? sp.status
      : "all";
  const [{ rows, total }, settings] = await Promise.all([
    listPurchases(org.id, { ...list, filter }),
    getOrgSettings(org.id),
  ]);
  const pathname = `/${orgSlug}/purchases`;
  const sortProps = { pathname, searchParams: sp, sort: list.sort };

  return (
    <>
      <StatusTabs
        pathname={pathname}
        searchParams={sp}
        current={filter === "all" ? "active" : filter}
        tabs={[
          { value: "active", label: "All" },
          { value: "ordered", label: "On order" },
          { value: "received", label: "Received" },
          { value: "cancelled", label: "Cancelled" },
        ]}
      />
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-muted-foreground border-b text-left">
            <tr>
              <SortHeader label="Order" column="number" {...sortProps} />
              <th className="px-4 py-2 font-medium">Supplier</th>
              <th className="hidden px-4 py-2 font-medium sm:table-cell">Status</th>
              <SortHeader
                label="Placed"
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
                {list.q ? `No purchase orders match "${list.q}".` : "No purchase orders here."}
              </EmptyRow>
            ) : (
              rows.map((p) => (
                <tr key={p.id} className="hover:bg-muted/40 border-b last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`${pathname}/${p.id}`} className="font-medium hover:underline">
                      {formatPurchaseNumber(p.number)}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{p.supplierName}</td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <PurchaseStatusBadge status={p.status} />
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 md:table-cell">
                    {date(p.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatMoney(p.totalCents, settings.currency)}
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
  const { role } = await requireFinance(orgSlug);
  if (!can(role, { purchase: ["create"] })) return null;
  return (
    <Link href={`/${orgSlug}/purchases/new`} className={buttonVariants()}>
      <Plus /> Order stock
    </Link>
  );
}

export default function Page({ params, searchParams }: PageProps<"/[orgSlug]/purchases">) {
  return (
    <>
      <PageHeader
        title="Purchases"
        description="Stock you've ordered from suppliers. Receiving an order adds it to stock and records the bill."
        actions={
          <Suspense>
            <NewButton params={params} />
          </Suspense>
        }
      />
      <Suspense>
        <SearchInput placeholder="Search supplier or PO number" />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading purchases…</p>}>
        <PurchaseTable params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
