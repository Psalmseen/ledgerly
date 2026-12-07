"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { createInvoiceFromOrder } from "@/features/invoices/actions";
import { cancelOrder, confirmOrder, fulfilOrder } from "@/features/orders/actions";
import type { ActionResult } from "@/lib/safe-action";

type Status = "draft" | "confirmed" | "fulfilled" | "cancelled";

export function OrderActions({
  orgSlug,
  orderId,
  status,
  hasInvoice,
  can,
}: {
  orgSlug: string;
  orderId: string;
  status: Status;
  hasInvoice: boolean;
  can: { update: boolean; cancel: boolean; invoice: boolean };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(fn: () => Promise<ActionResult<unknown>>, after?: (data: unknown) => void) {
    setError(null);
    startTransition(async () => {
      const result = await fn();
      if (!result.ok) return setError(result.error);
      if (after) after(result.data);
      else router.refresh();
    });
  }

  const input = { orderId };
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        {status === "draft" && can.update && (
          <Button disabled={pending} onClick={() => run(() => confirmOrder(orgSlug, input))}>
            Confirm order
          </Button>
        )}
        {(status === "confirmed" || status === "fulfilled") && !hasInvoice && can.invoice && (
          <Button
            disabled={pending}
            onClick={() =>
              run(
                () => createInvoiceFromOrder(orgSlug, input),
                (data) => router.push(`/${orgSlug}/invoices/${(data as { id: string }).id}`),
              )
            }
          >
            Create invoice
          </Button>
        )}
        {status === "confirmed" && can.update && (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => run(() => fulfilOrder(orgSlug, input))}
          >
            Mark fulfilled
          </Button>
        )}
        {(status === "draft" || status === "confirmed") && can.cancel && (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              if (window.confirm("Cancel this order? Confirmed orders return their stock.")) {
                run(() => cancelOrder(orgSlug, input));
              }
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
