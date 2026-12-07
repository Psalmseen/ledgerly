"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/data/field";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { updateSettings } from "@/features/settings/actions";
import { currencies, type SettingsInput } from "@/features/settings/schemas";

export function SettingsForm({
  orgSlug,
  values,
  canEdit,
}: {
  orgSlug: string;
  values: {
    name: string;
    currency: string;
    taxRate: string;
    invoicePrefix: string;
    paymentTermsDays: string;
  };
  canEdit: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    setError(null);
    setSaved(false);
    const input = Object.fromEntries(
      [...formData.entries()].map(([k, v]) => [k, String(v)]),
    ) as SettingsInput;
    startTransition(async () => {
      const result = await updateSettings(orgSlug, input);
      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      setFieldErrors({});
      setSaved(true);
      router.refresh();
    });
  }

  const err = (k: string) => fieldErrors[k]?.[0];
  return (
    <form action={onSubmit} className="space-y-6">
      <fieldset disabled={!canEdit || pending} className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Business name" error={err("name")} className="sm:col-span-2">
          <Input id="name" name="name" defaultValue={values.name} required />
        </Field>
        <Field
          id="currency"
          label="Currency"
          error={err("currency")}
          hint="Changes how amounts display; it doesn't convert existing amounts."
        >
          <NativeSelect
            id="currency"
            name="currency"
            defaultValue={values.currency}
            className="w-full"
          >
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          id="taxRate"
          label="Tax rate (%)"
          error={err("taxRate")}
          hint="Applied to new orders only."
        >
          <Input
            id="taxRate"
            name="taxRate"
            defaultValue={values.taxRate}
            inputMode="decimal"
            required
          />
        </Field>
        <Field
          id="invoicePrefix"
          label="Invoice prefix"
          error={err("invoicePrefix")}
          hint="e.g. INV- gives INV-0001"
        >
          <Input id="invoicePrefix" name="invoicePrefix" defaultValue={values.invoicePrefix} />
        </Field>
        <Field id="paymentTermsDays" label="Payment terms (days)" error={err("paymentTermsDays")}>
          <Input
            id="paymentTermsDays"
            name="paymentTermsDays"
            type="number"
            min={0}
            max={365}
            defaultValue={values.paymentTermsDays}
            required
          />
        </Field>
      </fieldset>
      <FormError message={error} />
      {saved && <p className="text-sm text-emerald-600 dark:text-emerald-400">Settings saved.</p>}
      {canEdit ? (
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
        </Button>
      ) : (
        <p className="text-muted-foreground text-sm">Only the owner can change these settings.</p>
      )}
    </form>
  );
}
