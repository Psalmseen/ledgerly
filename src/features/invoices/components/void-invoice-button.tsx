"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { voidInvoice } from "@/features/invoices/actions";

export function VoidInvoiceButton({ orgSlug, invoiceId }: { orgSlug: string; invoiceId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-destructive text-sm">{error}</span>}
      <Button
        variant="ghost"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Void this invoice? This can't be undone.")) return;
          startTransition(async () => {
            const result = await voidInvoice(orgSlug, { invoiceId });
            if (!result.ok) return setError(result.error);
            router.refresh();
          });
        }}
      >
        Void invoice
      </Button>
    </div>
  );
}
