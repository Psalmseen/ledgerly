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
import { getOrgSettings } from "@/features/settings/queries";
import { listSuppliers } from "@/features/suppliers/queries";
import { supplierSortable } from "@/features/suppliers/schemas";
import { parseListParams } from "@/lib/list-params";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireFinance } from "@/lib/session";

export const metadata: Metadata = { title: "Suppliers · Ledgerly" };

type SP = Record<string, string | string[] | undefined>;

async function SupplierTable({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SP>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org } = await requireFinance(orgSlug);
  const list = parseListParams(sp, supplierSortable, "name");
  const [{ rows, total }, settings] = await Promise.all([
    listSuppliers(org.id, list),
    getOrgSettings(org.id),
  ]);
  const pathname = `/${orgSlug}/suppliers`;
  const sortProps = { pathname, searchParams: sp, sort: list.sort };

  return (
    <>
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
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-muted-foreground border-b text-left">
            <tr>
              <SortHeader label="Name" column="name" {...sortProps} />
              <th className="hidden px-4 py-2 font-medium md:table-cell">Contact</th>
              <th className="px-4 py-2 text-right font-medium">You owe</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <EmptyRow colSpan={3}>
                {list.q ? `No suppliers match "${list.q}".` : "No suppliers yet."}
              </EmptyRow>
            ) : (
              rows.map((s) => (
                <tr key={s.id} className="hover:bg-muted/40 border-b last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`${pathname}/${s.id}`} className="font-medium hover:underline">
                      {s.name}
                    </Link>
                    {s.archivedAt && (
                      <Badge variant="outline" className="ml-2">
                        Archived
                      </Badge>
                    )}
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 md:table-cell">
                    {[s.contactName, s.email ?? s.phone].filter(Boolean).join(" · ")}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {s.owedCents > 0 ? formatMoney(s.owedCents, settings.currency) : "—"}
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
  if (!can(role, { supplier: ["create"] })) return null;
  return (
    <Link href={`/${orgSlug}/suppliers/new`} className={buttonVariants()}>
      <Plus /> New supplier
    </Link>
  );
}

export default function Page({ params, searchParams }: PageProps<"/[orgSlug]/suppliers">) {
  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Everyone you buy from."
        actions={
          <Suspense>
            <NewButton params={params} />
          </Suspense>
        }
      />
      <Suspense>
        <SearchInput placeholder="Search name, contact, email" />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading suppliers…</p>}>
        <SupplierTable params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
