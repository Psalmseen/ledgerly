"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/select";
import { cancelInvitation, removeMember, updateMemberRole } from "@/features/staff/actions";
import { assignableRoles } from "@/features/staff/schemas";

type Role = (typeof assignableRoles)[number];

export function MemberRowActions({
  orgSlug,
  memberId,
  role,
  canEdit,
  canRemove,
}: {
  orgSlug: string;
  memberId: string;
  role: string;
  canEdit: boolean;
  canRemove: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center justify-end gap-2">
      {error && <span className="text-destructive text-xs">{error}</span>}
      {canEdit ? (
        <NativeSelect
          aria-label="Role"
          defaultValue={role}
          disabled={pending}
          onChange={(e) =>
            startTransition(async () => {
              const result = await updateMemberRole(orgSlug, {
                memberId,
                role: e.target.value as Role,
              });
              setError(result.ok ? null : result.error);
            })
          }
        >
          {assignableRoles.map((r) => (
            <option key={r} value={r}>
              {r[0].toUpperCase() + r.slice(1)}
            </option>
          ))}
        </NativeSelect>
      ) : (
        <span className="text-sm capitalize">{role}</span>
      )}
      {canRemove && (
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await removeMember(orgSlug, { memberId });
              setError(result.ok ? null : result.error);
            })
          }
        >
          Remove
        </Button>
      )}
    </div>
  );
}

export function CancelInviteButton({
  orgSlug,
  invitationId,
}: {
  orgSlug: string;
  invitationId: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => void (await cancelInvitation(orgSlug, { invitationId })))
      }
    >
      Cancel
    </Button>
  );
}
