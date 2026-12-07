"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Field } from "@/components/data/field";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { recordPayment } from "@/features/invoices/actions";
import { paymentMethodLabel, paymentMethods } from "@/features/invoices/schemas";
import { centsToInput } from "@/lib/money";

export function RecordPaymentForm({
  orgSlug,
  invoiceId,
  balanceCents,
  currency,
}: {
  orgSlug: string;
  invoiceId: string;
  balanceCents: number;
  currency: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();
  const today = new Date().toISOString().slice(0, 10);

  function onSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await recordPayment(orgSlug, {
        invoiceId,
        amount: String(formData.get("amount")),
        method: String(formData.get("method")) as (typeof paymentMethods)[number],
        paidOn: String(formData.get("paidOn")),
        reference: String(formData.get("reference") ?? ""),
      });
      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      setFieldErrors({});
      formRef.current?.reset();
      router.refresh();
    });
  }

  return (
    <form ref={formRef} action={onSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field id="amount" label={`Amount (${currency})`} error={fieldErrors.amount?.[0]}>
          <Input
            id="amount"
            name="amount"
            inputMode="decimal"
            defaultValue={centsToInput(balanceCents)}
            required
          />
        </Field>
        <Field id="paidOn" label="Date" error={fieldErrors.paidOn?.[0]}>
          <Input id="paidOn" name="paidOn" type="date" defaultValue={today} max={today} required />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field id="method" label="Method">
          <NativeSelect id="method" name="method" defaultValue="bank_transfer" className="w-full">
            {paymentMethods.map((m) => (
              <option key={m} value={m}>
                {paymentMethodLabel[m]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="reference" label="Reference">
          <Input id="reference" name="reference" placeholder="Optional" />
        </Field>
      </div>
      <FormError message={error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Recording…" : "Record payment"}
      </Button>
    </form>
  );
}
