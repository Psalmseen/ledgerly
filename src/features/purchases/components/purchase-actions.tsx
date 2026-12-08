"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cancelPurchase, receivePurchase } from "@/features/purchases/actions";

export function PurchaseActions({
  orgSlug,
  purchaseId,
  canReceive,
  canCancel,
}: {
  orgSlug: string;
  purchaseId: string;
  canReceive: boolean;
  canCancel: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = { purchaseId };

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        {canReceive && (
          <Button
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                const r = await receivePurchase(orgSlug, input);
                if (!r.ok) return setError(r.error);
                router.refresh();
              })
            }
          >
            Mark received
          </Button>
        )}
        {canCancel && (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Cancel this purchase order?")) return;
              startTransition(async () => {
                setError(null);
                const r = await cancelPurchase(orgSlug, input);
                if (!r.ok) return setError(r.error);
                router.refresh();
              });
            }}
          >
            Cancel order
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-destructive max-w-md text-right text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
