import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

export const metadata: Metadata = { title: "New customer · Ledgerly" };

async function Form({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { role } = await requireMembership(orgSlug);
  if (!can(role, { customer: ["create"] })) notFound();
  return <CustomerForm orgSlug={orgSlug} />;
}

export default function Page({ params }: PageProps<"/[orgSlug]/customers/new">) {
  return (
    <>
      <PageHeader title="New customer" />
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
