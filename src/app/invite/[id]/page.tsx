import { and, eq, gt } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { invitation, organization } from "@/db/schema";
import { getSession } from "@/lib/session";
import { AcceptInvite } from "./accept-invite";

async function Invite({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();

  const [invite] = await db
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      orgName: organization.name,
      orgSlug: organization.slug,
    })
    .from(invitation)
    .innerJoin(organization, eq(invitation.organizationId, organization.id))
    .where(
      and(
        eq(invitation.id, id),
        eq(invitation.status, "pending"),
        gt(invitation.expiresAt, new Date()),
      ),
    )
    .limit(1);

  if (!invite) {
    return (
      <CardHeader>
        <CardTitle>Invitation not found</CardTitle>
        <CardDescription>It may have expired, been cancelled or already used.</CardDescription>
      </CardHeader>
    );
  }

  const redirect = encodeURIComponent(`/invite/${invite.id}`);
  return (
    <>
      <CardHeader>
        <CardTitle className="text-xl">Join {invite.orgName}</CardTitle>
        <CardDescription>
          You&apos;ve been invited as <strong>{invite.role ?? "staff"}</strong> ({invite.email}).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!session ? (
          <div className="flex gap-2">
            <Link href={`/sign-up?redirect=${redirect}`} className={buttonVariants()}>
              Create account
            </Link>
            <Link
              href={`/sign-in?redirect=${redirect}`}
              className={buttonVariants({ variant: "outline" })}
            >
              Sign in
            </Link>
          </div>
        ) : session.user.email.toLowerCase() !== invite.email.toLowerCase() ? (
          <p className="text-muted-foreground text-sm">
            You&apos;re signed in as {session.user.email}. Sign in with {invite.email} to accept.
          </p>
        ) : (
          <AcceptInvite invitationId={invite.id} orgSlug={invite.orgSlug} />
        )}
      </CardContent>
    </>
  );
}

export default function Page({ params }: PageProps<"/invite/[id]">) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <Card className="w-full max-w-md">
        <Suspense fallback={<CardHeader>Loading invitation…</CardHeader>}>
          <Invite params={params} />
        </Suspense>
      </Card>
    </main>
  );
}
