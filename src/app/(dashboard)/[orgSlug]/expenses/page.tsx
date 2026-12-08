import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyRow, Pagination, SortHeader, StatusTabs } from "@/components/data/list-controls";
import { SearchInput } from "@/components/data/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BillStatusBadge } from "@/features/bills/components/bill-status-badge";
import { CategoryFilter } from "@/features/bills/components/category-filter";
import { getPayables, listBills } from "@/features/bills/queries";
import {
  billFilters,
  billSortable,
  categoryLabel,
  expenseCategories,
  type ExpenseCategory,
} from "@/features/bills/schemas";
import { getOrgSettings } from "@/features/settings/queries";
import { parseListParams } from "@/lib/list-params";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireFinance } from "@/lib/session";

export const metadata: Metadata = { title: "Expenses · Ledgerly" };

type SP = Record<string, string | string[] | undefined>;
const date = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function Payables({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { org } = await requireFinance(orgSlug);
  const [p, settings] = await Promise.all([getPayables(org.id), getOrgSettings(org.id)]);
  const money = (c: number) => formatMoney(c, settings.currency);
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {[
        ["To pay", money(p.owedCents), `${p.owedCount} unpaid`],
        ["Overdue", money(p.overdueCents), `${p.overdueCount} past due`],
        ["Due in 7 days", money(p.dueSoonCents), "Plan for these next"],
      ].map(([label, value, sub], i) => (
        <Card key={label} className="p-5">
          <div className="text-muted-foreground text-sm">{label}</div>
          <div
            className={`mt-1 text-2xl font-semibold tabular-nums ${i === 1 && p.overdueCount > 0 ? "text-destructive" : ""}`}
          >
            {value}
          </div>
          <div className="text-muted-foreground mt-1 text-xs">{sub}</div>
        </Card>
      ))}
    </div>
  );
}

async function BillTable({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SP>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org } = await requireFinance(orgSlug);
  const list = parseListParams(sp, billSortable, "-incurredAt");
  const filter =
    typeof sp.status === "string" && (billFilters as readonly string[]).includes(sp.status)
      ? sp.status
      : "all";
  const category =
    typeof sp.category === "string" &&
    (expenseCategories as readonly string[]).includes(sp.category)
      ? (sp.category as ExpenseCategory)
      : null;
  const [{ rows, total }, settings] = await Promise.all([
    listBills(org.id, { ...list, filter, category }),
    getOrgSettings(org.id),
  ]);
  const pathname = `/${orgSlug}/expenses`;
  const sortProps = { pathname, searchParams: sp, sort: list.sort };

  return (
    <>
      <StatusTabs
        pathname={pathname}
        searchParams={sp}
        current={filter === "all" ? "active" : filter}
        tabs={[
          { value: "active", label: "All" },
          { value: "unpaid", label: "Unpaid" },
          { value: "overdue", label: "Overdue" },
          { value: "paid", label: "Paid" },
          { value: "void", label: "Void" },
        ]}
      />
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-muted-foreground border-b text-left">
            <tr>
              <th className="px-4 py-2 font-medium">Expense</th>
              <th className="hidden px-4 py-2 font-medium md:table-cell">Category</th>
              <th className="hidden px-4 py-2 font-medium sm:table-cell">Status</th>
              <SortHeader
                label="Date"
                column="incurredAt"
                className="hidden md:table-cell"
                {...sortProps}
              />
              <SortHeader
                label="Due"
                column="dueAt"
                className="hidden lg:table-cell"
                {...sortProps}
              />
              <SortHeader label="Amount" column="amount" className="text-right" {...sortProps} />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <EmptyRow colSpan={6}>
                {list.q ? `No expenses match "${list.q}".` : "No expenses here."}
              </EmptyRow>
            ) : (
              rows.map((b) => (
                <tr key={b.id} className="hover:bg-muted/40 border-b last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`${pathname}/${b.id}`} className="font-medium hover:underline">
                      {b.description}
                    </Link>
                    {b.supplierName && (
                      <div className="text-muted-foreground text-xs">{b.supplierName}</div>
                    )}
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 md:table-cell">
                    {categoryLabel[b.category]}
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <BillStatusBadge status={b.status} dueAt={b.dueAt} />
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 md:table-cell">
                    {date(b.incurredAt)}
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 lg:table-cell">
                    {b.status === "unpaid" ? date(b.dueAt) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatMoney(b.amountCents, settings.currency)}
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
  if (!can(role, { bill: ["create"] })) return null;
  return (
    <Link href={`/${orgSlug}/expenses/new`} className={buttonVariants()}>
      <Plus /> Record expense
    </Link>
  );
}

export default function Page({ params, searchParams }: PageProps<"/[orgSlug]/expenses">) {
  return (
    <>
      <PageHeader
        title="Expenses"
        description="Bills and running costs: rent, wages, stock and everything else going out."
        actions={
          <Suspense>
            <NewButton params={params} />
          </Suspense>
        }
      />
      <Suspense fallback={<div className="h-28" />}>
        <Payables params={params} />
      </Suspense>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Suspense>
          <SearchInput placeholder="Search description or supplier" />
          <CategoryFilter />
        </Suspense>
      </div>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading expenses…</p>}>
        <BillTable params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
