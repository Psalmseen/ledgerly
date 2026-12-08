import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { SupplierForm } from "@/features/suppliers/components/supplier-form";
import { can } from "@/lib/permissions";
import { requireFinance } from "@/lib/session";

export const metadata: Metadata = { title: "New supplier · Ledgerly" };

async function Form({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { role } = await requireFinance(orgSlug);
  if (!can(role, { supplier: ["create"] })) notFound();
  return <SupplierForm orgSlug={orgSlug} />;
}

export default function Page({ params }: PageProps<"/[orgSlug]/suppliers/new">) {
  return (
    <>
      <PageHeader title="New supplier" />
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
