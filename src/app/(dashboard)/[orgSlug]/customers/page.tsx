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
import { listCustomers } from "@/features/customers/queries";
import { customerSortable } from "@/features/customers/schemas";
import { parseListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

export const metadata: Metadata = { title: "Customers · Ledgerly" };

type SP = Record<string, string | string[] | undefined>;

async function CustomerTable({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SP>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org } = await requireMembership(orgSlug);
  const list = parseListParams(sp, customerSortable, "name");
  const { rows, total } = await listCustomers(org.id, list);
  const pathname = `/${orgSlug}/customers`;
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
              <SortHeader
                label="Email"
                column="email"
                className="hidden md:table-cell"
                {...sortProps}
              />
              <th className="hidden px-4 py-2 font-medium lg:table-cell">Phone</th>
              <SortHeader label="Added" column="createdAt" className="text-right" {...sortProps} />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <EmptyRow colSpan={4}>
                {list.q ? `No customers match "${list.q}".` : "No customers yet."}
              </EmptyRow>
            ) : (
              rows.map((c) => (
                <tr key={c.id} className="hover:bg-muted/40 border-b last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`${pathname}/${c.id}`} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    {c.company && <div className="text-muted-foreground text-xs">{c.company}</div>}
                    {c.archivedAt && (
                      <Badge variant="outline" className="ml-2">
                        Archived
                      </Badge>
                    )}
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 md:table-cell">
                    {c.email}
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 lg:table-cell">
                    {c.phone}
                  </td>
                  <td className="text-muted-foreground px-4 py-3 text-right">
                    {c.createdAt.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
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
  if (!can(role, { customer: ["create"] })) return null;
  return (
    <Link href={`/${orgSlug}/customers/new`} className={buttonVariants()}>
      <Plus /> New customer
    </Link>
  );
}

export default function Page({ params, searchParams }: PageProps<"/[orgSlug]/customers">) {
  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone you sell to."
        actions={
          <Suspense>
            <NewButton params={params} />
          </Suspense>
        }
      />
      <Suspense>
        <SearchInput placeholder="Search name, email, company, phone" />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading customers…</p>}>
        <CustomerTable params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
