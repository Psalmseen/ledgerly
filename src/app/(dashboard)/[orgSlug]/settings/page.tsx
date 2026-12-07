import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SettingsForm } from "@/features/settings/components/settings-form";
import { getOrgSettings } from "@/features/settings/queries";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

export const metadata: Metadata = { title: "Settings · Ledgerly" };

async function Settings({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { org, role } = await requireMembership(orgSlug);
  const s = await getOrgSettings(org.id);
  return (
    <SettingsForm
      orgSlug={orgSlug}
      canEdit={can(role, { settings: ["update"] })}
      values={{
        name: org.name,
        currency: s.currency,
        taxRate: String(s.taxRateBps / 100),
        invoicePrefix: s.invoicePrefix,
        paymentTermsDays: String(s.paymentTermsDays),
      }}
    />
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/settings">) {
  return (
    <>
      <PageHeader
        title="Settings"
        description="How your business shows up on orders and invoices."
      />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Business</CardTitle>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
            <Settings params={params} />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}
