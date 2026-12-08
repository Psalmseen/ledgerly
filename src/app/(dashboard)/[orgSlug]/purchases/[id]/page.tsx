import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityList } from "@/features/activity/activity-list";
import { listEntityActivity } from "@/features/activity/queries";
import { BillStatusBadge } from "@/features/bills/components/bill-status-badge";
import { PurchaseActions } from "@/features/purchases/components/purchase-actions";
import { PurchaseStatusBadge } from "@/features/purchases/components/purchase-status-badge";
import { getPurchase } from "@/features/purchases/queries";
import { getOrgSettings } from "@/features/settings/queries";
import { formatPurchaseNumber } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireFinance } from "@/lib/session";

async function Purchase({ params }: { params: Promise<{ orgSlug: string; id: string }> }) {
  const { orgSlug, id } = await params;
  const { org, role } = await requireFinance(orgSlug);
  const [po, settings, activity] = await Promise.all([
    getPurchase(org.id, id),
    getOrgSettings(org.id),
    listEntityActivity(org.id, "purchase", id),
  ]);
  if (!po) notFound();
  const money = (c: number) => formatMoney(c, settings.currency);
  const fmt = (d: Date | null) =>
    d ? d.toLocaleDateString("en-GB", { dateStyle: "medium" }) : null;
  const open = po.status === "ordered";

  return (
    <>
      <PageHeader
        title={`Purchase ${formatPurchaseNumber(po.number)}`}
        description={
          <span className="inline-flex items-center gap-2">
            <PurchaseStatusBadge status={po.status} />
            <Link href={`/${orgSlug}/suppliers/${po.supplier.id}`} className="hover:underline">
              {po.supplier.name}
            </Link>
          </span>
        }
        actions={
          open && (
            <PurchaseActions
              orgSlug={orgSlug}
              purchaseId={id}
              canReceive={can(role, { purchase: ["receive"] })}
              canCancel={can(role, { purchase: ["cancel"] })}
            />
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Items</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground border-y text-left">
                <tr>
                  <th className="px-6 py-2 font-medium">Product</th>
                  <th className="px-6 py-2 text-right font-medium">Qty</th>
                  <th className="hidden px-6 py-2 text-right font-medium sm:table-cell">
                    Unit cost
                  </th>
                  <th className="px-6 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {po.items.map((i) => (
                  <tr key={i.id} className="border-b">
                    <td className="px-6 py-3">
                      <Link
                        href={`/${orgSlug}/products/${i.productId}`}
                        className="hover:underline"
                      >
                        {i.productName}
                      </Link>
                      <div className="text-muted-foreground font-mono text-xs">{i.sku}</div>
                    </td>
                    <td className="px-6 py-3 text-right tabular-nums">{i.quantity}</td>
                    <td className="hidden px-6 py-3 text-right tabular-nums sm:table-cell">
                      {money(i.unitCostCents)}
                    </td>
                    <td className="px-6 py-3 text-right tabular-nums">{money(i.lineTotalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ml-auto flex max-w-xs justify-between px-6 py-4 text-sm font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{money(po.totalCents)}</span>
            </div>
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                {[
                  ["Placed", fmt(po.createdAt)],
                  ["Expected", fmt(po.expectedAt)],
                  ["Received", fmt(po.receivedAt)],
                  ["Cancelled", fmt(po.cancelledAt)],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">Bill</dt>
                  <dd>
                    {po.bill ? (
                      <Link
                        href={`/${orgSlug}/expenses/${po.bill.id}`}
                        className="inline-flex items-center gap-2 hover:underline"
                      >
                        <BillStatusBadge status={po.bill.status} dueAt={po.bill.dueAt} />
                        View bill
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">Raised on receipt</span>
                    )}
                  </dd>
                </div>
              </dl>
              {po.notes && <p className="mt-4 text-sm whitespace-pre-wrap">{po.notes}</p>}
            </CardContent>
          </Card>
          <ActivityList items={activity} />
        </div>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/purchases/[id]">) {
  return (
    <>
      <Link
        href="../purchases"
        className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" /> Purchases
      </Link>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading purchase…</p>}>
        <Purchase params={params} />
      </Suspense>
    </>
  );
}
