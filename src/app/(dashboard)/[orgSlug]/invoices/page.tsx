import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyRow, Pagination, SortHeader, StatusTabs } from "@/components/data/list-controls";
import { SearchInput } from "@/components/data/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { InvoiceStatusBadge } from "@/features/invoices/components/invoice-status-badge";
import { listInvoices } from "@/features/invoices/queries";
import { invoiceFilters, invoiceSortable } from "@/features/invoices/schemas";
import { getOrgSettings } from "@/features/settings/queries";
import { formatInvoiceNumber, invoiceDisplayStatus } from "@/lib/documents";
import { parseListParams } from "@/lib/list-params";
import { formatMoney } from "@/lib/money";
import { requireMembership } from "@/lib/session";

export const metadata: Metadata = { title: "Invoices · Ledgerly" };

type SP = Record<string, string | string[] | undefined>;
const date = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function InvoiceTable({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SP>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org } = await requireMembership(orgSlug);
  const list = parseListParams(sp, invoiceSortable, "-number");
  const filter =
    typeof sp.status === "string" && (invoiceFilters as readonly string[]).includes(sp.status)
      ? sp.status
      : "all";
  const [{ rows, total }, settings] = await Promise.all([
    listInvoices(org.id, { ...list, filter }),
    getOrgSettings(org.id),
  ]);
  const pathname = `/${orgSlug}/invoices`;
  const sortProps = { pathname, searchParams: sp, sort: list.sort };
  const money = (c: number) => formatMoney(c, settings.currency);

  return (
    <>
      <StatusTabs
        pathname={pathname}
        searchParams={sp}
        current={filter === "all" ? "active" : filter}
        tabs={[
          { value: "active", label: "All" },
          { value: "open", label: "Open" },
          { value: "overdue", label: "Overdue" },
          { value: "paid", label: "Paid" },
          { value: "void", label: "Void" },
        ]}
      />
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-muted-foreground border-b text-left">
            <tr>
              <SortHeader label="Invoice" column="number" {...sortProps} />
              <th className="px-4 py-2 font-medium">Customer</th>
              <th className="hidden px-4 py-2 font-medium sm:table-cell">Status</th>
              <SortHeader
                label="Due"
                column="dueAt"
                className="hidden md:table-cell"
                {...sortProps}
              />
              <SortHeader label="Total" column="total" className="text-right" {...sortProps} />
              <th className="hidden px-4 py-2 text-right font-medium lg:table-cell">Balance</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <EmptyRow colSpan={6}>
                {list.q ? `No invoices match "${list.q}".` : "No invoices here."}
              </EmptyRow>
            ) : (
              rows.map((inv) => (
                <tr key={inv.id} className="hover:bg-muted/40 border-b last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`${pathname}/${inv.id}`}
                      className="font-medium tabular-nums hover:underline"
                    >
                      {formatInvoiceNumber(inv.number, settings.invoicePrefix)}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{inv.customerName}</td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <InvoiceStatusBadge status={invoiceDisplayStatus(inv)} />
                  </td>
                  <td className="text-muted-foreground hidden px-4 py-3 md:table-cell">
                    {date(inv.dueAt)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(inv.totalCents)}</td>
                  <td className="hidden px-4 py-3 text-right tabular-nums lg:table-cell">
                    {inv.status === "void" ? "—" : money(inv.totalCents - inv.amountPaidCents)}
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

export default function Page({ params, searchParams }: PageProps<"/[orgSlug]/invoices">) {
  return (
    <>
      <PageHeader title="Invoices" description="Create invoices from confirmed orders." />
      <Suspense>
        <SearchInput placeholder="Search customer or invoice number" />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading invoices…</p>}>
        <InvoiceTable params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
