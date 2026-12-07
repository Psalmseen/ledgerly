import { ArrowLeft, Download } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityList } from "@/features/activity/activity-list";
import { listEntityActivity } from "@/features/activity/queries";
import { InvoiceStatusBadge } from "@/features/invoices/components/invoice-status-badge";
import { RecordPaymentForm } from "@/features/invoices/components/record-payment-form";
import { VoidInvoiceButton } from "@/features/invoices/components/void-invoice-button";
import { getInvoice } from "@/features/invoices/queries";
import { paymentMethodLabel } from "@/features/invoices/schemas";
import { getOrgSettings } from "@/features/settings/queries";
import { formatInvoiceNumber, formatOrderNumber, invoiceDisplayStatus } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

const date = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function Invoice({ params }: { params: Promise<{ orgSlug: string; id: string }> }) {
  const { orgSlug, id } = await params;
  const { org, role } = await requireMembership(orgSlug);
  const [inv, settings, invoiceActivity, paymentActivity] = await Promise.all([
    getInvoice(org.id, id),
    getOrgSettings(org.id),
    listEntityActivity(org.id, "invoice", id),
    listEntityActivity(org.id, "payment", id),
  ]);
  if (!inv) notFound();
  const money = (c: number) => formatMoney(c, settings.currency);
  const balance = inv.totalCents - inv.amountPaidCents;
  const status = invoiceDisplayStatus(inv);
  const activity = [...invoiceActivity, ...paymentActivity].sort(
    (a, b) => +b.createdAt - +a.createdAt,
  );

  return (
    <>
      <PageHeader
        title={`Invoice ${formatInvoiceNumber(inv.number, settings.invoicePrefix)}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <InvoiceStatusBadge status={status} />
            <Link href={`/${orgSlug}/customers/${inv.customer.id}`} className="hover:underline">
              {inv.customer.name}
            </Link>
            <span>·</span>
            <Link href={`/${orgSlug}/orders/${inv.orderId}`} className="hover:underline">
              Order {formatOrderNumber(inv.orderNumber)}
            </Link>
          </span>
        }
        actions={
          <>
            {inv.status === "open" &&
              inv.amountPaidCents === 0 &&
              can(role, { invoice: ["void"] }) && (
                <VoidInvoiceButton orgSlug={orgSlug} invoiceId={id} />
              )}
            <a
              href={`/api/v1/invoices/${id}/pdf`}
              className={buttonVariants({ variant: "outline" })}
            >
              <Download /> PDF
            </a>
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Issued", date(inv.issuedAt)],
          ["Due", date(inv.dueAt)],
          ["Total", money(inv.totalCents)],
          ["Balance due", inv.status === "void" ? "—" : money(balance)],
        ].map(([k, v]) => (
          <Card key={k}>
            <CardHeader>
              <p className="text-muted-foreground text-sm">{k}</p>
              <p
                className={`text-xl font-semibold tabular-nums ${k === "Balance due" && status === "overdue" ? "text-red-600" : ""}`}
              >
                {v}
              </p>
            </CardHeader>
          </Card>
        ))}
      </div>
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
                    <th className="px-6 py-2 font-medium">Description</th>
                    <th className="px-6 py-2 text-right font-medium">Qty</th>
                    <th className="hidden px-6 py-2 text-right font-medium sm:table-cell">
                      Unit price
                    </th>
                    <th className="px-6 py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {inv.items.map((i) => (
                    <tr key={i.id} className="border-b">
                      <td className="px-6 py-3">
                        {i.productName}
                        <div className="text-muted-foreground font-mono text-xs">{i.sku}</div>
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
                  <dd className="tabular-nums">{money(inv.subtotalCents)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Tax</dt>
                  <dd className="tabular-nums">{money(inv.taxCents)}</dd>
                </div>
                <div className="flex justify-between border-t pt-1 font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{money(inv.totalCents)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Paid</dt>
                  <dd className="tabular-nums">{money(inv.amountPaidCents)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Payments</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {inv.payments.length === 0 ? (
                <p className="text-muted-foreground px-6 pb-6 text-sm">No payments yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {inv.payments.map((p) => (
                      <tr key={p.id} className="border-t">
                        <td className="px-6 py-3">
                          {date(p.paidAt)}
                          <div className="text-muted-foreground text-xs">
                            {paymentMethodLabel[p.method]}
                            {p.reference ? ` · ${p.reference}` : ""}
                            {p.byName ? ` · by ${p.byName}` : ""}
                          </div>
                        </td>
                        <td className="px-6 py-3 text-right tabular-nums">
                          {money(p.amountCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          {inv.status === "open" && can(role, { payment: ["create"] }) && (
            <Card>
              <CardHeader>
                <CardTitle>Record a payment</CardTitle>
              </CardHeader>
              <CardContent>
                <RecordPaymentForm
                  orgSlug={orgSlug}
                  invoiceId={id}
                  balanceCents={balance}
                  currency={settings.currency}
                />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Bill to</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{inv.customer.name}</p>
              {inv.customer.company && <p>{inv.customer.company}</p>}
              {inv.customer.email && <p className="text-muted-foreground">{inv.customer.email}</p>}
              {inv.customer.address && (
                <p className="text-muted-foreground">
                  {[
                    inv.customer.address.line1,
                    inv.customer.address.city,
                    inv.customer.address.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              )}
            </CardContent>
          </Card>
          <ActivityList items={activity} />
        </div>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/invoices/[id]">) {
  return (
    <>
      <Link
        href="../invoices"
        className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" /> Invoices
      </Link>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading invoice…</p>}>
        <Invoice params={params} />
      </Suspense>
    </>
  );
}
