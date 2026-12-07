"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { authClient } from "@/lib/auth-client";

export function AcceptInvite({ invitationId, orgSlug }: { invitationId: string; orgSlug: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-3">
      <FormError message={error} />
      <div className="flex gap-2">
        <Button
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const { error } = await authClient.organization.acceptInvitation({ invitationId });
              if (error) return setError(error.message ?? "Could not accept the invitation.");
              router.push(`/${orgSlug}`);
              router.refresh();
            })
          }
        >
          Accept invitation
        </Button>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await authClient.organization.rejectInvitation({ invitationId });
              router.push("/dashboard");
            })
          }
        >
          Decline
        </Button>
      </div>
    </div>
  );
}
