import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchiveButton } from "@/components/data/archive-button";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityList } from "@/features/activity/activity-list";
import { listEntityActivity } from "@/features/activity/queries";
import { setCustomerArchived } from "@/features/customers/actions";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { getCustomer } from "@/features/customers/queries";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

async function Customer({ params }: { params: Promise<{ orgSlug: string; id: string }> }) {
  const { orgSlug, id } = await params;
  const { org, role } = await requireMembership(orgSlug);
  const customer = await getCustomer(org.id, id);
  if (!customer) notFound();
  const activity = await listEntityActivity(org.id, "customer", id);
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
            <CardHeader>
              <CardTitle>Orders and invoices</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-sm">
              This customer&apos;s orders and invoices will show here once ordering is added.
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
