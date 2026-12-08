import { ArrowLeft, Plus } from "lucide-react";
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
import { BillStatusBadge } from "@/features/bills/components/bill-status-badge";
import { PurchaseStatusBadge } from "@/features/purchases/components/purchase-status-badge";
import { getOrgSettings } from "@/features/settings/queries";
import { setSupplierArchived } from "@/features/suppliers/actions";
import { SupplierForm } from "@/features/suppliers/components/supplier-form";
import { getSupplier, supplierHistory } from "@/features/suppliers/queries";
import { formatPurchaseNumber } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireFinance } from "@/lib/session";

const date = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function Supplier({ params }: { params: Promise<{ orgSlug: string; id: string }> }) {
  const { orgSlug, id } = await params;
  const { org, role } = await requireFinance(orgSlug);
  const supplier = await getSupplier(org.id, id);
  if (!supplier) notFound();
  const [activity, history, settings] = await Promise.all([
    listEntityActivity(org.id, "supplier", id),
    supplierHistory(org.id, id),
    getOrgSettings(org.id),
  ]);
  const money = (c: number) => formatMoney(c, settings.currency);
  const archived = Boolean(supplier.archivedAt);
  const owed = history.bills
    .filter((b) => b.status === "unpaid")
    .reduce((s, b) => s + b.amountCents, 0);

  return (
    <>
      <PageHeader
        title={supplier.name}
        description={
          <>
            {owed > 0 ? `You owe ${money(owed)}` : "Nothing owed"}
            {archived && (
              <Badge variant="outline" className="ml-2">
                Archived
              </Badge>
            )}
          </>
        }
        actions={
          <>
            {!archived && can(role, { purchase: ["create"] }) && (
              <Link href={`/${orgSlug}/purchases/new`} className={buttonVariants()}>
                <Plus /> Order stock
              </Link>
            )}
            {can(role, { supplier: ["archive"] }) && (
              <ArchiveButton
                orgSlug={orgSlug}
                id={id}
                archived={archived}
                noun="supplier"
                action={setSupplierArchived}
              />
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              {can(role, { supplier: ["update"] }) ? (
                <SupplierForm
                  orgSlug={orgSlug}
                  supplier={{
                    id,
                    name: supplier.name,
                    contactName: supplier.contactName,
                    email: supplier.email,
                    phone: supplier.phone,
                    notes: supplier.notes,
                  }}
                />
              ) : (
                <p className="text-sm">
                  {supplier.email ?? supplier.phone ?? "No contact details"}
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Purchase orders</CardTitle>
            </CardHeader>
            <CardContent>
              {history.purchases.length === 0 ? (
                <p className="text-muted-foreground text-sm">Nothing ordered yet.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {history.purchases.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-4 py-2">
                      <Link
                        href={`/${orgSlug}/purchases/${p.id}`}
                        className="font-medium hover:underline"
                      >
                        {formatPurchaseNumber(p.number)}
                      </Link>
                      <span className="text-muted-foreground">{date(p.createdAt)}</span>
                      <PurchaseStatusBadge status={p.status} />
                      <span className="ml-auto tabular-nums">{money(p.totalCents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Bills</CardTitle>
            </CardHeader>
            <CardContent>
              {history.bills.length === 0 ? (
                <p className="text-muted-foreground text-sm">No bills yet.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {history.bills.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-4 py-2">
                      <Link href={`/${orgSlug}/expenses/${b.id}`} className="hover:underline">
                        {b.description}
                      </Link>
                      <BillStatusBadge status={b.status} dueAt={b.dueAt} />
                      <span className="ml-auto tabular-nums">{money(b.amountCents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
        <ActivityList items={activity} />
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/suppliers/[id]">) {
  return (
    <>
      <Link
        href="../suppliers"
        className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" /> Suppliers
      </Link>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading supplier…</p>}>
        <Supplier params={params} />
      </Suspense>
    </>
  );
}
