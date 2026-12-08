import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { PurchaseForm } from "@/features/purchases/components/purchase-form";
import { getPurchaseFormOptions } from "@/features/purchases/queries";
import { getOrgSettings } from "@/features/settings/queries";
import { can } from "@/lib/permissions";
import { requireFinance } from "@/lib/session";

export const metadata: Metadata = { title: "Order stock · Ledgerly" };

async function Form({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org, role } = await requireFinance(orgSlug);
  if (!can(role, { purchase: ["create"] })) notFound();
  const [{ suppliers, products }, settings] = await Promise.all([
    getPurchaseFormOptions(org.id),
    getOrgSettings(org.id),
  ]);
  const preselect =
    typeof sp.product === "string" && products.some((p) => p.id === sp.product)
      ? sp.product
      : undefined;
  return (
    <PurchaseForm
      orgSlug={orgSlug}
      suppliers={suppliers}
      products={products}
      currency={settings.currency}
      defaultProductId={preselect}
    />
  );
}

export default function Page({ params, searchParams }: PageProps<"/[orgSlug]/purchases/new">) {
  return (
    <>
      <PageHeader
        title="Order stock"
        description="Stock is added when you mark the order as received."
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
