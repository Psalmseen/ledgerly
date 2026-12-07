import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchiveButton } from "@/components/data/archive-button";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityList } from "@/features/activity/activity-list";
import { listEntityActivity } from "@/features/activity/queries";
import { setCustomerArchived } from "@/features/customers/actions";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { getCustomer } from "@/features/customers/queries";
import { InvoiceStatusBadge } from "@/features/invoices/components/invoice-status-badge";
import { customerBalance, listCustomerInvoices } from "@/features/invoices/queries";
import { OrderStatusBadge } from "@/features/orders/components/order-status-badge";
import { listCustomerOrders } from "@/features/orders/queries";
import { getOrgSettings } from "@/features/settings/queries";
import { formatInvoiceNumber, formatOrderNumber, invoiceDisplayStatus } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

async function Customer({ params }: { params: Promise<{ orgSlug: string; id: string }> }) {
  const { orgSlug, id } = await params;
  const { org, role } = await requireMembership(orgSlug);
  const customer = await getCustomer(org.id, id);
  if (!customer) notFound();
  const [activity, orders, invoices, balance, settings] = await Promise.all([
    listEntityActivity(org.id, "customer", id),
    listCustomerOrders(org.id, id),
    listCustomerInvoices(org.id, id),
    customerBalance(org.id, id),
    getOrgSettings(org.id),
  ]);
  const money = (c: number) => formatMoney(c, settings.currency);
  const canEdit = can(role, { customer: ["update"] });
  const archived = Boolean(customer.archivedAt);

  return (
    <>
      <PageHeader
        title={customer.name}
        description={
          <>
            {customer.company ?? customer.email ?? "Customer"}
            {archived && (
              <Badge variant="outline" className="ml-2">
                Archived
              </Badge>
            )}
          </>
        }
        actions={
          can(role, { customer: ["archive"] }) && (
            <ArchiveButton
              orgSlug={orgSlug}
              id={id}
              archived={archived}
              noun="customer"
              action={setCustomerArchived}
            />
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            {canEdit ? (
              <CustomerForm
                orgSlug={orgSlug}
                customer={{
                  id,
                  name: customer.name,
                  email: customer.email,
                  phone: customer.phone,
                  company: customer.company,
                  notes: customer.notes,
                  ...customer.address,
                }}
              />
            ) : (
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {[
                  ["Email", customer.email],
                  ["Phone", customer.phone],
                  ["Company", customer.company],
                  ["City", customer.address?.city],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd>{v ?? "—"}</dd>
                  </div>
                ))}
              </dl>
            )}
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Orders</CardTitle>
              {!archived && can(role, { order: ["create"] }) && (
                <Link
                  href={`/${orgSlug}/orders/new?customer=${id}`}
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  New order
                </Link>
              )}
            </CardHeader>
            <CardContent className="p-0">
              {orders.length === 0 ? (
                <p className="text-muted-foreground px-6 pb-6 text-sm">No orders yet.</p>
              ) : (
                <ul>
                  {orders.map((o) => (
                    <li
                      key={o.id}
                      className="flex items-center justify-between border-t px-6 py-2 text-sm"
                    >
                      <Link href={`/${orgSlug}/orders/${o.id}`} className="hover:underline">
                        {formatOrderNumber(o.number)}
                      </Link>
                      <span className="flex items-center gap-2">
                        <OrderStatusBadge status={o.status} />
                        <span className="tabular-nums">{money(o.totalCents)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Invoices</CardTitle>
              <p className="text-muted-foreground text-sm">Balance owed: {money(balance)}</p>
            </CardHeader>
            <CardContent className="p-0">
              {invoices.length === 0 ? (
                <p className="text-muted-foreground px-6 pb-6 text-sm">No invoices yet.</p>
              ) : (
                <ul>
                  {invoices.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex items-center justify-between border-t px-6 py-2 text-sm"
                    >
                      <Link href={`/${orgSlug}/invoices/${inv.id}`} className="hover:underline">
                        {formatInvoiceNumber(inv.number, settings.invoicePrefix)}
                      </Link>
                      <span className="flex items-center gap-2">
                        <InvoiceStatusBadge status={invoiceDisplayStatus(inv)} />
                        <span className="tabular-nums">{money(inv.totalCents)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <ActivityList items={activity} />
        </div>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/customers/[id]">) {
  return (
    <>
      <Link
        href="../customers"
        className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" /> Customers
      </Link>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading customer…</p>}>
        <Customer params={params} />
      </Suspense>
    </>
  );
}
