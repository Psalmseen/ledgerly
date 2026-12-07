import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InviteForm } from "@/features/staff/components/invite-form";
import {
  CancelInviteButton,
  MemberRowActions,
} from "@/features/staff/components/member-row-actions";
import { listMembers, listPendingInvitations } from "@/features/staff/queries";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

export const metadata: Metadata = { title: "Staff · Ledgerly" };

async function Staff({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { user, org, role } = await requireMembership(orgSlug);
  const [members, invitations] = await Promise.all([
    listMembers(org.id),
    listPendingInvitations(org.id),
  ]);
  const canInvite = can(role, { invitation: ["create"] });
  const canEdit = can(role, { member: ["update"] });
  const canRemove = can(role, { member: ["delete"] });

  return (
    <div className="space-y-6">
      {canInvite && (
        <Card>
          <CardHeader>
            <CardTitle>Invite a team member</CardTitle>
            <CardDescription>
              Managers handle products and billing. Staff handle customers and orders.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <InviteForm orgSlug={orgSlug} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Members ({members.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground border-y text-left">
              <tr>
                <th className="px-6 py-2 font-medium">Name</th>
                <th className="hidden px-6 py-2 font-medium sm:table-cell">Email</th>
                <th className="px-6 py-2 text-right font-medium">Role</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const isSelf = m.userId === user.id;
                const isOwner = m.role === "owner";
                return (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="px-6 py-3">
                      {m.name}
                      {isSelf && <span className="text-muted-foreground"> (you)</span>}
                    </td>
                    <td className="text-muted-foreground hidden px-6 py-3 sm:table-cell">
                      {m.email}
                    </td>
                    <td className="px-6 py-3">
                      <MemberRowActions
                        orgSlug={orgSlug}
                        memberId={m.id}
                        role={m.role}
                        canEdit={canEdit && !isSelf && !isOwner}
                        canRemove={canRemove && !isSelf && !isOwner}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {invitations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending invitations</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ul>
              {invitations.map((i) => (
                <li
                  key={i.id}
                  className="flex items-center justify-between border-t px-6 py-3 text-sm"
                >
                  <span>
                    {i.email} <span className="text-muted-foreground capitalize">· {i.role}</span>
                  </span>
                  {canInvite && <CancelInviteButton orgSlug={orgSlug} invitationId={i.id} />}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/staff">) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Staff</h1>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading staff…</p>}>
        <Staff params={params} />
      </Suspense>
    </>
  );
}
