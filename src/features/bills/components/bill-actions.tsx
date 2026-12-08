"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { payBill, voidBill } from "@/features/bills/actions";
import { paymentMethodLabel, paymentMethods } from "@/features/invoices/schemas";

const today = () => new Date().toISOString().slice(0, 10);

export function BillActions({
  orgSlug,
  billId,
  canPay,
  canVoid,
}: {
  orgSlug: string;
  billId: string;
  canPay: boolean;
  canVoid: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function pay(fd: FormData) {
    setError(null);
    startTransition(async () => {
      const r = await payBill(orgSlug, {
        billId,
        paidOn: String(fd.get("paidOn")),
        method: String(fd.get("method")) as (typeof paymentMethods)[number],
        reference: String(fd.get("reference") ?? ""),
      });
      if (!r.ok) return setError(r.fieldErrors?.paidOn?.[0] ?? r.error);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {canPay && (
        <form action={pay} className="grid gap-3 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end">
          <div className="space-y-1">
            <Label htmlFor="paidOn">Paid on</Label>
            <Input id="paidOn" name="paidOn" type="date" defaultValue={today()} max={today()} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="method">Method</Label>
            <NativeSelect id="method" name="method" defaultValue="bank_transfer">
              {paymentMethods.map((m) => (
                <option key={m} value={m}>
                  {paymentMethodLabel[m]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="reference">Reference</Label>
            <Input id="reference" name="reference" placeholder="Optional" />
          </div>
          <Button type="submit" disabled={pending}>
            Mark as paid
          </Button>
        </form>
      )}
      {canVoid && (
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() => {
            if (!window.confirm("Void this expense? It will no longer count anywhere.")) return;
            startTransition(async () => {
              setError(null);
              const r = await voidBill(orgSlug, { billId });
              if (!r.ok) return setError(r.error);
              router.refresh();
            });
          }}
        >
          Void expense
        </Button>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
