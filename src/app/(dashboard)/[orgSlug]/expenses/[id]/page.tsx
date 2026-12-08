import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityList } from "@/features/activity/activity-list";
import { listEntityActivity } from "@/features/activity/queries";
import { BillActions } from "@/features/bills/components/bill-actions";
import { BillStatusBadge } from "@/features/bills/components/bill-status-badge";
import { getBill } from "@/features/bills/queries";
import { categoryLabel } from "@/features/bills/schemas";
import { paymentMethodLabel } from "@/features/invoices/schemas";
import { getOrgSettings } from "@/features/settings/queries";
import { formatPurchaseNumber } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireFinance } from "@/lib/session";

const date = (d: Date) => d.toLocaleDateString("en-GB", { dateStyle: "medium" });

async function Bill({ params }: { params: Promise<{ orgSlug: string; id: string }> }) {
  const { orgSlug, id } = await params;
  const { org, role } = await requireFinance(orgSlug);
  const [b, settings, activity] = await Promise.all([
    getBill(org.id, id),
    getOrgSettings(org.id),
    listEntityActivity(org.id, "bill", id),
  ]);
  if (!b) notFound();
  const unpaid = b.status === "unpaid";
  const rows: [string, React.ReactNode][] = [
    ["Category", categoryLabel[b.category]],
    [
      "Supplier",
      b.supplier ? (
        <Link href={`/${orgSlug}/suppliers/${b.supplier.id}`} className="hover:underline">
          {b.supplier.name}
        </Link>
      ) : (
        "—"
      ),
    ],
    ["Date", date(b.incurredAt)],
  ];
  if (unpaid) rows.push(["Due", date(b.dueAt)]);
  if (b.paidAt) rows.push(["Paid", `${date(b.paidAt)}, ${paymentMethodLabel[b.paidMethod!]}`]);
  if (b.reference) rows.push(["Reference", b.reference]);
  if (b.purchase)
    rows.push([
      "Purchase order",
      <Link key="po" href={`/${orgSlug}/purchases/${b.purchase.id}`} className="hover:underline">
        {formatPurchaseNumber(b.purchase.number)}
      </Link>,
    ]);

  return (
    <>
      <PageHeader
        title={b.description}
        description={
          <span className="inline-flex items-center gap-2">
            <BillStatusBadge status={b.status} dueAt={b.dueAt} />
            <span className="text-foreground font-semibold tabular-nums">
              {formatMoney(b.amountCents, settings.currency)}
            </span>
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                {rows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="text-right">{v}</dd>
                  </div>
                ))}
              </dl>
              {b.category === "inventory" && (
                <p className="text-muted-foreground mt-4 text-xs">
                  Stock purchases aren&apos;t counted as expenses in profit and loss. They count as
                  cost of goods when the stock sells.
                </p>
              )}
            </CardContent>
          </Card>
          {unpaid && (can(role, { bill: ["pay"] }) || can(role, { bill: ["void"] })) && (
            <Card>
              <CardHeader>
                <CardTitle>Pay this bill</CardTitle>
              </CardHeader>
              <CardContent>
                <BillActions
                  orgSlug={orgSlug}
                  billId={id}
                  canPay={can(role, { bill: ["pay"] })}
                  canVoid={can(role, { bill: ["void"] }) && !b.purchaseOrderId}
                />
              </CardContent>
            </Card>
          )}
        </div>
        <ActivityList items={activity} />
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/expenses/[id]">) {
  return (
    <>
      <Link
        href="../expenses"
        className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" /> Expenses
      </Link>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading expense…</p>}>
        <Bill params={params} />
      </Suspense>
    </>
  );
}
