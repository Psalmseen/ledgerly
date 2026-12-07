import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ProductForm } from "@/features/products/components/product-form";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

export const metadata: Metadata = { title: "New product · Ledgerly" };

async function Form({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { role } = await requireMembership(orgSlug);
  if (!can(role, { product: ["create"] })) notFound();
  return <ProductForm orgSlug={orgSlug} />;
}

export default function Page({ params }: PageProps<"/[orgSlug]/products/new">) {
  return (
    <>
      <PageHeader title="New product" />
      <Card>
        <CardContent className="pt-6">
          <Suspense>
            <Form params={params} />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}
