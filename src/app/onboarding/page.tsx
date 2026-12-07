import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CreateOrgForm } from "@/features/organizations/components/create-org-form";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Set up your business · Ledgerly" };

async function Gate({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}

export default function Page() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">Set up your business</CardTitle>
          <CardDescription>
            You&apos;ll be the owner. You can invite your team afterwards.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense>
            <Gate>
              <CreateOrgForm />
            </Gate>
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
