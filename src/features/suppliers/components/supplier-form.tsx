"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/data/field";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createSupplier, updateSupplier } from "@/features/suppliers/actions";
import type { SupplierInput } from "@/features/suppliers/schemas";

type Errors = Record<string, string[] | undefined>;

export function SupplierForm({
  orgSlug,
  supplier,
}: {
  orgSlug: string;
  supplier?: { id: string } & Partial<Record<keyof SupplierInput, string | null>>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    const input = Object.fromEntries(
      [...formData.entries()].map(([k, v]) => [k, String(v)]),
    ) as SupplierInput;
    setError(null);
    startTransition(async () => {
      const result = supplier
        ? await updateSupplier(orgSlug, { ...input, id: supplier.id })
        : await createSupplier(orgSlug, input);
      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      setFieldErrors({});
      if (supplier) router.refresh();
      else router.push(`/${orgSlug}/suppliers/${result.data.id}`);
    });
  }

  const f = (name: keyof SupplierInput) => ({
    id: name,
    name,
    defaultValue: supplier?.[name] ?? "",
    "aria-invalid": !!fieldErrors[name],
  });
  const err = (name: string) => fieldErrors[name]?.[0];

  return (
    <form action={onSubmit} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Name" error={err("name")}>
          <Input {...f("name")} required autoFocus={!supplier} />
        </Field>
        <Field id="contactName" label="Contact person" error={err("contactName")}>
          <Input {...f("contactName")} />
        </Field>
        <Field id="email" label="Email" error={err("email")}>
          <Input {...f("email")} type="email" />
        </Field>
        <Field id="phone" label="Phone" error={err("phone")}>
          <Input {...f("phone")} type="tel" />
        </Field>
      </div>
      <Field id="notes" label="Notes" error={err("notes")}>
        <Textarea {...f("notes")} rows={3} placeholder="Payment terms, account number…" />
      </Field>
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : supplier ? "Save changes" : "Create supplier"}
      </Button>
    </form>
  );
}
