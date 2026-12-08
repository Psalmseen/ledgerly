import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ExpenseForm } from "@/features/bills/components/expense-form";
import { listSupplierOptions } from "@/features/suppliers/queries";
import { can } from "@/lib/permissions";
import { requireFinance } from "@/lib/session";

export const metadata: Metadata = { title: "Record expense · Ledgerly" };

async function Form({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { org, role } = await requireFinance(orgSlug);
  if (!can(role, { bill: ["create"] })) notFound();
  return <ExpenseForm orgSlug={orgSlug} suppliers={await listSupplierOptions(org.id)} />;
}

export default function Page({ params }: PageProps<"/[orgSlug]/expenses/new">) {
  return (
    <>
      <PageHeader
        title="Record expense"
        description="Rent, wages, software and other running costs. Stock you buy goes through Purchases."
      />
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
