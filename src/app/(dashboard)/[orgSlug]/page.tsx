import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RevenueChart } from "@/features/dashboard/components/revenue-chart";
import { StatTile } from "@/features/dashboard/components/stat-tile";
import {
  getKpis,
  lowStockProducts,
  recentActivity,
  revenueByMonth,
  topCustomers,
  topProducts,
} from "@/features/dashboard/queries";
import { getPayables } from "@/features/bills/queries";
import { profitByMonth } from "@/features/profit/queries";
import { getOrgSettings } from "@/features/settings/queries";
import { compactMoney } from "@/lib/chart";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

const entityPath: Record<string, string> = {
  customer: "customers",
  product: "products",
  order: "orders",
  invoice: "invoices",
  payment: "invoices",
  supplier: "suppliers",
  purchase: "purchases",
  bill: "expenses",
};

function Skeleton({ className }: { className: string }) {
  return <div className={`bg-muted animate-pulse rounded-xl ${className}`} />;
}

async function Dashboard({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { user, org, role } = await requireMembership(orgSlug);
  const finance = can(role, { finance: ["read"] });
  const [settings, kpis, revenue, products, customers, lowStock, activity, profit, payables] =
    await Promise.all([
      getOrgSettings(org.id),
      getKpis(org.id),
      revenueByMonth(org.id),
      topProducts(org.id),
      topCustomers(org.id),
      lowStockProducts(org.id),
      recentActivity(org.id),
      finance ? profitByMonth(org.id, 2) : null,
      finance ? getPayables(org.id) : null,
    ]);
  const cur = settings.currency;
  const base = `/${orgSlug}`;
  const prev = kpis.revenueLastMonthToDateCents;
  const delta =
    prev > 0
      ? { pct: ((kpis.revenueThisMonthCents - prev) / prev) * 100, vs: "same point last month" }
      : null;
  const o = kpis.ordersThisMonth;
  const orderCount = (o.draft ?? 0) + (o.confirmed ?? 0) + (o.fulfilled ?? 0) + (o.cancelled ?? 0);
  const yearTotal = revenue.reduce((s, m) => s + m.cents, 0);
  const maxProduct = Math.max(1, ...products.map((p) => p.cents));
  const maxCustomer = Math.max(1, ...customers.map((c) => c.cents));

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{org.name}</h1>
        <p className="text-muted-foreground">Welcome back, {user.name.split(" ")[0]}.</p>
      </div>

      {profit && payables ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label="Cash received this month"
            value={formatMoney(kpis.revenueThisMonthCents, cur)}
            delta={delta}
            href={`${base}/invoices?status=paid`}
          />
          <StatTile
            label={profit[1].netCents < 0 ? "Net loss this month" : "Net profit this month"}
            value={formatMoney(profit[1].netCents, cur)}
            sub={`${formatMoney(profit[0].netCents, cur)} last month`}
            tone={profit[1].netCents < 0 ? "critical" : undefined}
            href={`${base}/profit`}
          />
          <StatTile
            label="Customers owe you"
            value={formatMoney(kpis.outstandingCents, cur)}
            sub={
              kpis.overdueCount > 0
                ? `${formatMoney(kpis.overdueCents, cur)} overdue on ${kpis.overdueCount} invoice${kpis.overdueCount === 1 ? "" : "s"}`
                : `${kpis.outstandingCount} open invoice${kpis.outstandingCount === 1 ? "" : "s"}, none overdue`
            }
            tone={kpis.overdueCount > 0 ? "critical" : undefined}
            href={`${base}/invoices?status=${kpis.overdueCount > 0 ? "overdue" : "open"}`}
          />
          <StatTile
            label="You owe suppliers"
            value={formatMoney(payables.owedCents, cur)}
            sub={
              payables.overdueCount > 0
                ? `${formatMoney(payables.overdueCents, cur)} overdue on ${payables.overdueCount} bill${payables.overdueCount === 1 ? "" : "s"}`
                : `${payables.owedCount} unpaid bill${payables.owedCount === 1 ? "" : "s"}, none overdue`
            }
            tone={payables.overdueCount > 0 ? "warning" : undefined}
            href={`${base}/expenses?status=${payables.overdueCount > 0 ? "overdue" : "unpaid"}`}
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label="Cash received this month"
            value={formatMoney(kpis.revenueThisMonthCents, cur)}
            delta={delta}
            href={`${base}/invoices?status=paid`}
          />
          <StatTile
            label="Outstanding"
            value={formatMoney(kpis.outstandingCents, cur)}
            sub={`${kpis.outstandingCount} open invoice${kpis.outstandingCount === 1 ? "" : "s"}`}
            href={`${base}/invoices?status=open`}
          />
          <StatTile
            label="Overdue"
            value={formatMoney(kpis.overdueCents, cur)}
            sub={`${kpis.overdueCount} invoice${kpis.overdueCount === 1 ? "" : "s"} past due`}
            tone={kpis.overdueCount > 0 ? "critical" : undefined}
            href={`${base}/invoices?status=overdue`}
          />
          <StatTile
            label="Low-stock products"
            value={String(kpis.lowStockCount)}
            sub="At or below their alert level"
            tone={kpis.lowStockCount > 0 ? "warning" : undefined}
            href={`${base}/products?lowStock=1`}
          />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Cash received per month</CardTitle>
            <CardDescription>
              Payments recorded over the last 12 months · {compactMoney(yearTotal, cur)} in total
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RevenueChart data={revenue} currency={cur} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Orders this month</CardTitle>
            <CardDescription>{orderCount} created since the 1st</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y text-sm">
              {(
                [
                  ["Draft", o.draft, "draft"],
                  ["Confirmed", o.confirmed, "confirmed"],
                  ["Fulfilled", o.fulfilled, "fulfilled"],
                  ["Cancelled", o.cancelled, "cancelled"],
                ] as const
              ).map(([label, n, status]) => (
                <div key={label} className="flex items-center justify-between py-2">
                  <dt>
                    <Link href={`${base}/orders?status=${status}`} className="hover:underline">
                      {label}
                    </Link>
                  </dt>
                  <dd className="font-medium tabular-nums">{n ?? 0}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Top products</CardTitle>
            <CardDescription>By sales, last 90 days</CardDescription>
          </CardHeader>
          <CardContent>
            {products.length === 0 ? (
              <p className="text-muted-foreground text-sm">No confirmed sales yet.</p>
            ) : (
              <ol className="space-y-3 text-sm">
                {products.map((p) => (
                  <li key={p.productId} className="space-y-1">
                    <div className="flex justify-between gap-2">
                      <Link
                        href={`${base}/products/${p.productId}`}
                        className="truncate hover:underline"
                      >
                        {p.name}
                      </Link>
                      <span className="tabular-nums">{compactMoney(p.cents, cur)}</span>
                    </div>
                    <div className="bg-muted h-1 rounded-full" aria-hidden>
                      <div
                        className="bg-chart-1 h-1 rounded-full"
                        style={{ width: `${(p.cents / maxProduct) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Top customers</CardTitle>
            <CardDescription>By payments, last 90 days</CardDescription>
          </CardHeader>
          <CardContent>
            {customers.length === 0 ? (
              <p className="text-muted-foreground text-sm">No payments yet.</p>
            ) : (
              <ol className="space-y-3 text-sm">
                {customers.map((c) => (
                  <li key={c.customerId} className="space-y-1">
                    <div className="flex justify-between gap-2">
                      <Link
                        href={`${base}/customers/${c.customerId}`}
                        className="truncate hover:underline"
                      >
                        {c.name}
                      </Link>
                      <span className="tabular-nums">{compactMoney(c.cents, cur)}</span>
                    </div>
                    <div className="bg-muted h-1 rounded-full" aria-hidden>
                      <div
                        className="bg-chart-1 h-1 rounded-full"
                        style={{ width: `${(c.cents / maxCustomer) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Running low</CardTitle>
            <CardDescription>
              Restock these soon
              {!finance && kpis.lowStockCount > 0 && ` · ${kpis.lowStockCount} in total`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {lowStock.length === 0 ? (
              <p className="text-muted-foreground text-sm">Everything is well stocked.</p>
            ) : (
              <ul className="divide-y text-sm">
                {lowStock.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <Link href={`${base}/products/${p.id}`} className="truncate hover:underline">
                      {p.name}
                    </Link>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      <span
                        className={
                          p.stockQty === 0
                            ? "font-medium text-red-600 dark:text-red-400"
                            : "text-foreground font-medium"
                        }
                      >
                        {p.stockQty}
                      </span>{" "}
                      / {p.lowStockThreshold}
                      {finance && (
                        <Link
                          href={`${base}/purchases/new?product=${p.id}`}
                          className="text-foreground ml-3 text-xs font-medium hover:underline"
                        >
                          Reorder
                        </Link>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          {activity.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Nothing yet. Add a customer or product to get started.
            </p>
          ) : (
            <ul className="divide-y text-sm">
              {activity.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2"
                >
                  <span>
                    <span className="font-medium">{a.actorName ?? "Someone"}</span>{" "}
                    {entityPath[a.entityType] ? (
                      <Link
                        href={`${base}/${entityPath[a.entityType]}/${a.entityId}`}
                        className="hover:underline"
                      >
                        {a.summary.charAt(0).toLowerCase() + a.summary.slice(1)}
                      </Link>
                    ) : (
                      a.summary
                    )}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {a.createdAt.toLocaleString("en-GB", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <Skeleton className="h-14 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <Skeleton className="h-80" />
    </>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard params={params} />
    </Suspense>
  );
}
