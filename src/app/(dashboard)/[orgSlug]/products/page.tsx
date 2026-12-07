import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyRow, Pagination, SortHeader, StatusTabs } from "@/components/data/list-controls";
import { SearchInput } from "@/components/data/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StockBadge } from "@/features/products/components/stock-badge";
import { listProducts } from "@/features/products/queries";
import { productSortable } from "@/features/products/schemas";
import { getOrgSettings } from "@/features/settings/queries";
import { parseListParams } from "@/lib/list-params";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";
import { cn } from "@/lib/utils";
import { withParams } from "@/lib/url";

export const metadata: Metadata = { title: "Products · Ledgerly" };

type SP = Record<string, string | string[] | undefined>;

async function ProductTable({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SP>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org } = await requireMembership(orgSlug);
  const list = parseListParams(sp, productSortable, "name");
  const lowStock = sp.lowStock === "1";
  const [{ rows, total }, settings] = await Promise.all([
    listProducts(org.id, { ...list, lowStock }),
    getOrgSettings(org.id),
  ]);
  const pathname = `/${orgSlug}/products`;
  const sortProps = { pathname, searchParams: sp, sort: list.sort };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <StatusTabs
          pathname={pathname}
          searchParams={sp}
          current={list.status}
          tabs={[
            { value: "active", label: "Active" },
            { value: "archived", label: "Archived" },
            { value: "all", label: "All" },
          ]}
        />
        <Link
          href={withParams(pathname, sp, { lowStock: lowStock ? null : "1", page: null })}
          aria-pressed={lowStock}
          className={cn(
            buttonVariants({ variant: lowStock ? "secondary" : "ghost", size: "sm" }),
            lowStock && "ring-ring/40 ring-1",
          )}
        >
          Low stock only
        </Link>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-muted-foreground border-b text-left">
            <tr>
              <SortHeader label="Product" column="name" {...sortProps} />
              <SortHeader
                label="SKU"
                column="sku"
                className="hidden md:table-cell"
                {...sortProps}
              />
              <SortHeader label="Price" column="price" className="text-right" {...sortProps} />
              <SortHeader label="In stock" column="stock" className="text-right" {...sortProps} />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <EmptyRow colSpan={4}>
                {list.q
                  ? `No products match "${list.q}".`
                  : lowStock
                    ? "Nothing is low on stock."
                    : "No products yet."}
              </EmptyRow>
            ) : (
              rows.map((p) => (
                <tr key={p.id} className="hover:bg-muted/40 border-b last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`${pathname}/${p.id}`} className="font-medium hover:underline">
                      {p.name}
                    </Link>
                    {p.archivedAt && (
                      <Badge variant="outline" className="ml-2">
                        Archived
                      </Badge>
                    )}
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 font-mono text-xs md:table-cell">
                    {p.sku}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatMoney(p.priceCents, settings.currency)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-flex items-center gap-2">
                      <StockBadge qty={p.stockQty} threshold={p.lowStockThreshold} />
                      <span className="tabular-nums">{p.stockQty}</span>
                    </span>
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
  if (!can(role, { product: ["create"] })) return null;
  return (
    <Link href={`/${orgSlug}/products/new`} className={buttonVariants()}>
      <Plus /> New product
    </Link>
  );
}

export default function Page({ params, searchParams }: PageProps<"/[orgSlug]/products">) {
  return (
    <>
      <PageHeader
        title="Products"
        description="Your catalogue and stock on hand."
        actions={
          <Suspense>
            <NewButton params={params} />
          </Suspense>
        }
      />
      <Suspense>
        <SearchInput placeholder="Search name or SKU" />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading products…</p>}>
        <ProductTable params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
