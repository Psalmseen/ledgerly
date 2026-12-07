"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Field } from "@/components/data/field";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { adjustStock } from "@/features/products/actions";
import { stockAdjustmentReasons } from "@/features/products/schemas";

const reasonLabels: Record<(typeof stockAdjustmentReasons)[number], string> = {
  restock: "Restock (received)",
  return: "Customer return",
  adjustment: "Count correction",
  damage: "Damaged / lost",
};

export function StockAdjustForm({ orgSlug, productId }: { orgSlug: string; productId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    setError(null);
    const reason = String(formData.get("reason")) as (typeof stockAdjustmentReasons)[number];
    const amount = Number(formData.get("qty"));
    // Damage always removes stock; the user types a positive number.
    const qtyDelta = reason === "damage" ? -Math.abs(amount) : amount;
    startTransition(async () => {
      const result = await adjustStock(orgSlug, {
        productId,
        qtyDelta,
        reason,
        note: String(formData.get("note") ?? ""),
      });
      if (!result.ok) return setError(result.fieldErrors?.qtyDelta?.[0] ?? result.error);
      formRef.current?.reset();
      router.refresh();
    });
  }

  return (
    <form ref={formRef} action={onSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field id="reason" label="Reason">
          <NativeSelect id="reason" name="reason" defaultValue="restock" className="w-full">
            {stockAdjustmentReasons.map((r) => (
              <option key={r} value={r}>
                {reasonLabels[r]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="qty" label="Quantity" hint="Use a negative number to remove">
          <Input id="qty" name="qty" type="number" step={1} required />
        </Field>
      </div>
      <Field id="note" label="Note (optional)">
        <Input id="note" name="note" placeholder="e.g. Supplier delivery #1042" />
      </Field>
      <FormError message={error} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Record stock change"}
      </Button>
    </form>
  );
}
