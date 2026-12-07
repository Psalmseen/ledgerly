import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { OrderForm } from "@/features/orders/components/order-form";
import { getOrderFormOptions } from "@/features/orders/queries";
import { getOrgSettings } from "@/features/settings/queries";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

export const metadata: Metadata = { title: "New order · Ledgerly" };

async function Form({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org, role } = await requireMembership(orgSlug);
  if (!can(role, { order: ["create"] })) notFound();
  const [{ customers, products }, settings] = await Promise.all([
    getOrderFormOptions(org.id),
    getOrgSettings(org.id),
  ]);
  const preselect =
    typeof sp.customer === "string" && customers.some((c) => c.id === sp.customer)
      ? sp.customer
      : undefined;
  return (
    <OrderForm
      orgSlug={orgSlug}
      customers={customers}
      products={products}
      taxRateBps={settings.taxRateBps}
      currency={settings.currency}
      defaultCustomerId={preselect}
    />
  );
}

export default function Page({ params, searchParams }: PageProps<"/[orgSlug]/orders/new">) {
  return (
    <>
      <PageHeader
        title="New order"
        description="Saved as a draft. Stock is taken when you confirm it."
      />
      <Card>
        <CardContent className="pt-6">
          <Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
            <Form params={params} searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}
