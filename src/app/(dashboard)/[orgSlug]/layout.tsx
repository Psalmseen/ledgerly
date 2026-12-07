import Link from "next/link";
import { Suspense } from "react";
import { OrgSwitcher } from "@/components/layout/org-switcher";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { listUserOrganizations } from "@/features/organizations/queries";
import { isDemoUser } from "@/lib/demo";
import { requireMembership } from "@/lib/session";

/** Checks membership before anything org-scoped renders, then draws the chrome. */
async function OrgShell({
  params,
  children,
}: {
  params: Promise<{ orgSlug: string }>;
  children: React.ReactNode;
}) {
  const { orgSlug } = await params;
  const { user, role } = await requireMembership(orgSlug);
  const orgs = await listUserOrganizations(user.id);

  return (
    <div className="flex min-h-screen w-full">
      <aside className="bg-muted/30 hidden w-60 shrink-0 flex-col gap-6 border-r p-4 md:flex">
        <Link href={`/${orgSlug}`} className="px-3 text-sm font-semibold tracking-wide uppercase">
          Ledgerly
        </Link>
        <OrgSwitcher current={orgSlug} orgs={orgs} />
        <SidebarNav />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-4 border-b px-6">
          <div className="md:hidden">
            <OrgSwitcher current={orgSlug} orgs={orgs} />
          </div>
          <div className="ml-auto">
            <UserMenu name={user.name} role={role} />
          </div>
        </header>
        {isDemoUser(user) && (
          <div className="border-b bg-amber-50 px-6 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            You&apos;re exploring a read-only demo with a year of sample data.{" "}
            <Link href="/sign-up" className="font-medium underline underline-offset-4">
              Create your own account
            </Link>{" "}
            to make changes.
          </div>
        )}
        <main className="flex-1 space-y-6 p-6">{children}</main>
      </div>
    </div>
  );
}

export default function OrgLayout({ params, children }: LayoutProps<"/[orgSlug]">) {
  return (
    <Suspense
      fallback={<div className="text-muted-foreground m-auto text-sm">Loading dashboard…</div>}
    >
      <OrgShell params={params}>{children}</OrgShell>
    </Suspense>
  );
}
