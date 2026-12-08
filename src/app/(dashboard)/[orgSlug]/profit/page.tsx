import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { categoryLabel, type ExpenseCategory } from "@/features/bills/schemas";
import { StatTile } from "@/features/dashboard/components/stat-tile";
import { ProfitChart } from "@/features/profit/components/profit-chart";
import { margin, profitByMonth, sumMonths } from "@/features/profit/queries";
import { getOrgSettings } from "@/features/settings/queries";
import { formatMoney } from "@/lib/money";
import { requireFinance } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Profit & loss · Ledgerly" };

const pct = (v: number | null) => (v === null ? "—" : `${v.toFixed(1)}%`);

async function Report({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { org } = await requireFinance(orgSlug);
  const [months, settings] = await Promise.all([profitByMonth(org.id, 12), getOrgSettings(org.id)]);
  const money = (c: number) => formatMoney(c, settings.currency);
  const year = sumMonths(months);
  const thisMonth = sumMonths(months.slice(-1));
  const lastMonth = sumMonths(months.slice(-2, -1));
  const periods = [
    { label: "This month", t: thisMonth },
    { label: "Last month", t: lastMonth },
    { label: "Last 12 months", t: year },
  ];
  const categories = (Object.keys(year.opexByCategory) as ExpenseCategory[]).sort(
    (a, b) => (year.opexByCategory[b] ?? 0) - (year.opexByCategory[a] ?? 0),
  );
  const biggest = Math.max(1, ...categories.map((c) => year.opexByCategory[c] ?? 0));

  const line = (
    label: string,
    value: (t: typeof year) => number,
    opts: {
      strong?: boolean;
      indent?: boolean;
      negative?: boolean;
      sub?: (t: typeof year) => string;
    } = {},
  ) => (
    <tr key={label} className={cn("border-b last:border-0", opts.strong && "font-semibold")}>
      <th
        scope="row"
        className={cn(
          "py-2 pr-4 text-left",
          opts.strong ? "font-semibold" : "font-normal",
          opts.indent && "text-muted-foreground pl-4",
        )}
      >
        {label}
      </th>
      {periods.map((p) => {
        const v = value(p.t);
        return (
          <td key={p.label} className="py-2 pl-4 text-right tabular-nums">
            <span className={cn(opts.strong && v < 0 && "text-destructive")}>
              {opts.negative && v !== 0 ? `(${money(v)})` : money(v)}
            </span>
            {opts.sub && (
              <div className="text-muted-foreground text-xs font-normal">{opts.sub(p.t)}</div>
            )}
          </td>
        );
      })}
    </tr>
  );

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Revenue, last 12 months"
          value={money(year.revenueCents)}
          sub="Invoiced, before tax"
        />
        <StatTile
          label="Gross margin"
          value={pct(margin(year.grossCents, year.revenueCents))}
          sub={`${money(year.grossCents)} after cost of goods`}
        />
        <StatTile
          label="Operating expenses"
          value={money(year.opexCents)}
          sub={`${pct(margin(year.opexCents, year.revenueCents))} of revenue`}
        />
        <StatTile
          label={year.netCents < 0 ? "Net loss" : "Net profit"}
          value={money(year.netCents)}
          sub={`${pct(margin(year.netCents, year.revenueCents))} net margin`}
          tone={year.netCents < 0 ? "critical" : undefined}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Net profit per month</CardTitle>
          <p className="text-muted-foreground text-sm">
            Revenue minus cost of goods and operating expenses. Hover a month for the breakdown.
          </p>
        </CardHeader>
        <CardContent>
          <ProfitChart data={months} currency={settings.currency} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Profit and loss statement</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-sm">
              <thead className="text-muted-foreground border-b">
                <tr>
                  <th className="py-2 text-left font-medium">
                    <span className="sr-only">Line</span>
                  </th>
                  {periods.map((p) => (
                    <th key={p.label} className="py-2 pl-4 text-right font-medium">
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {line("Revenue", (t) => t.revenueCents)}
                {line("Cost of goods sold", (t) => t.cogsCents, { negative: true, indent: true })}
                {line("Gross profit", (t) => t.grossCents, {
                  strong: true,
                  sub: (t) => `${pct(margin(t.grossCents, t.revenueCents))} margin`,
                })}
                {categories.map((c) =>
                  line(categoryLabel[c], (t) => t.opexByCategory[c] ?? 0, {
                    negative: true,
                    indent: true,
                  }),
                )}
                {line("Operating expenses", (t) => t.opexCents, { negative: true })}
                {line("Net profit", (t) => t.netCents, {
                  strong: true,
                  sub: (t) => `${pct(margin(t.netCents, t.revenueCents))} margin`,
                })}
              </tbody>
            </table>
            <p className="text-muted-foreground mt-4 text-xs">
              Accrual basis: revenue counts when invoiced and costs when incurred, whether or not
              the cash has moved. Stock purchases count as cost of goods when the stock sells.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Where the money goes</CardTitle>
            <p className="text-muted-foreground text-sm">Operating expenses, last 12 months</p>
          </CardHeader>
          <CardContent>
            {categories.length === 0 ? (
              <p className="text-muted-foreground text-sm">No expenses recorded yet.</p>
            ) : (
              <ul className="space-y-3">
                {categories.map((c) => {
                  const v = year.opexByCategory[c] ?? 0;
                  return (
                    <li key={c} className="space-y-1 text-sm">
                      <div className="flex justify-between gap-4">
                        <span>{categoryLabel[c]}</span>
                        <span className="tabular-nums">{money(v)}</span>
                      </div>
                      <div className="bg-muted h-1 rounded-full">
                        <div
                          className="bg-chart-1 h-1 rounded-full"
                          style={{ width: `${(v / biggest) * 100}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/profit">) {
  return (
    <>
      <PageHeader
        title="Profit & loss"
        description="Is the business making money, and where does it go?"
      />
      <Suspense fallback={<p className="text-muted-foreground text-sm">Crunching the numbers…</p>}>
        <Report params={params} />
      </Suspense>
    </>
  );
}
