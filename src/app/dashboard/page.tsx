import { redirect } from "next/navigation";
import { Suspense } from "react";
import { listUserOrganizations } from "@/features/organizations/queries";
import { requireUser } from "@/lib/session";

/** Sends a signed-in user to their first organization, or to onboarding. */
async function Resolve(): Promise<null> {
  const user = await requireUser();
  const [first] = await listUserOrganizations(user.id);
  redirect(first ? `/${first.slug}` : "/onboarding");
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted-foreground m-auto text-sm">Loading…</p>}>
      <Resolve />
    </Suspense>
  );
}
