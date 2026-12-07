import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityList } from "@/features/activity/activity-list";
import { listEntityActivity } from "@/features/activity/queries";
import { OrderActions } from "@/features/orders/components/order-actions";
import { OrderStatusBadge } from "@/features/orders/components/order-status-badge";
import { getOrder } from "@/features/orders/queries";
import { getOrgSettings } from "@/features/settings/queries";
import { formatInvoiceNumber, formatOrderNumber } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

async function Order({ params }: { params: Promise<{ orgSlug: string; id: string }> }) {
  const { orgSlug, id } = await params;
  const { org, role } = await requireMembership(orgSlug);
  const [order, settings, activity] = await Promise.all([
    getOrder(org.id, id),
    getOrgSettings(org.id),
    listEntityActivity(org.id, "order", id),
  ]);
  if (!order) notFound();
  const money = (c: number) => formatMoney(c, settings.currency);
  const fmt = (d: Date | null) =>
    d ? d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : null;

  return (
    <>
      <PageHeader
        title={`Order ${formatOrderNumber(order.number)}`}
        description={
          <span className="inline-flex items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <Link href={`/${orgSlug}/customers/${order.customer.id}`} className="hover:underline">
              {order.customer.name}
            </Link>
          </span>
        }
        actions={
          <OrderActions
            orgSlug={orgSlug}
            orderId={id}
            status={order.status}
            hasInvoice={Boolean(order.invoice)}
            can={{
              update: can(role, { order: ["update"] }),
              cancel: can(role, { order: ["cancel"] }),
              invoice: can(role, { invoice: ["create"] }),
            }}
          />
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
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
                      Unit price
                    </th>
                    <th className="px-6 py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={i.id} className="border-b">
                      <td className="px-6 py-3">
                        <Link
                          href={`/${orgSlug}/products/${i.productId}`}
                          className="hover:underline"
                        >
                          {i.productName}
                        </Link>
                        <div className="text-muted-foreground font-mono text-xs">{i.sku}</div>
                        {order.status === "draft" && i.inStock < i.quantity && (
                          <div className="text-xs text-amber-600">Only {i.inStock} in stock</div>
                        )}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums">{i.quantity}</td>
                      <td className="hidden px-6 py-3 text-right tabular-nums sm:table-cell">
                        {money(i.unitPriceCents)}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums">
                        {money(i.lineTotalCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className="ml-auto max-w-xs space-y-1 px-6 py-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="tabular-nums">{money(order.subtotalCents)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Tax ({order.taxRateBps / 100}%)</dt>
                  <dd className="tabular-nums">{money(order.taxCents)}</dd>
                </div>
                <div className="flex justify-between border-t pt-1 font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{money(order.totalCents)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          {order.notes && (
            <Card>
              <CardHeader>
                <CardTitle>Notes</CardTitle>
              </CardHeader>
              <CardContent className="text-sm whitespace-pre-wrap">{order.notes}</CardContent>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                {[
                  ["Created", fmt(order.createdAt)],
                  ["Confirmed", fmt(order.confirmedAt)],
                  ["Fulfilled", fmt(order.fulfilledAt)],
                  ["Cancelled", fmt(order.cancelledAt)],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Invoice</dt>
                  <dd>
                    {order.invoice ? (
                      <Link
                        href={`/${orgSlug}/invoices/${order.invoice.id}`}
                        className="hover:underline"
                      >
                        {formatInvoiceNumber(order.invoice.number, settings.invoicePrefix)}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          <ActivityList items={activity} />
        </div>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/orders/[id]">) {
  return (
    <>
      <Link
        href="../orders"
        className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" /> Orders
      </Link>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading order…</p>}>
        <Order params={params} />
      </Suspense>
    </>
  );
}
