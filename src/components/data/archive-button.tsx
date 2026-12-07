"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/safe-action";

/** Toggles archived state through any `(slug, {id, archived})` action. */
export function ArchiveButton({
  orgSlug,
  id,
  archived,
  noun,
  action,
}: {
  orgSlug: string;
  id: string;
  archived: boolean;
  noun: string;
  action: (
    slug: string,
    input: { id: string; archived: boolean },
  ) => Promise<ActionResult<unknown>>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-destructive text-sm">{error}</span>}
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await action(orgSlug, { id, archived: !archived });
            if (!result.ok) return setError(result.error);
            router.refresh();
          })
        }
      >
        {archived ? `Restore ${noun}` : `Archive ${noun}`}
      </Button>
    </div>
  );
}
