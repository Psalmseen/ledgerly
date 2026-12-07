"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { inviteMember } from "@/features/staff/actions";
import { assignableRoles } from "@/features/staff/schemas";

export function InviteForm({ orgSlug }: { orgSlug: string }) {
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    setError(null);
    setLink(null);
    const email = String(formData.get("email") ?? "");
    const role = String(formData.get("role") ?? "staff") as (typeof assignableRoles)[number];
    startTransition(async () => {
      const result = await inviteMember(orgSlug, { email, role });
      if (!result.ok) return setError(result.fieldErrors?.email?.[0] ?? result.error);
      setLink(`${window.location.origin}/invite/${result.data.invitationId}`);
    });
  }

  return (
    <form action={onSubmit} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2">
          <Label htmlFor="invite-email">Email</Label>
          <Input id="invite-email" name="email" type="email" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="invite-role">Role</Label>
          <NativeSelect
            id="invite-role"
            name="role"
            defaultValue="staff"
            className="w-full sm:w-36"
          >
            {assignableRoles.map((r) => (
              <option key={r} value={r}>
                {r[0].toUpperCase() + r.slice(1)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Inviting…" : "Send invite"}
        </Button>
      </div>
      <FormError message={error} />
      {link && (
        <p className="text-muted-foreground text-sm">
          Invitation created. Share this link:{" "}
          <code className="text-foreground break-all">{link}</code>
        </p>
      )}
    </form>
  );
}
