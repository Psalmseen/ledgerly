"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/data/field";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createCustomer, updateCustomer } from "@/features/customers/actions";
import type { CustomerInput } from "@/features/customers/schemas";

type Errors = Record<string, string[] | undefined>;

export function CustomerForm({
  orgSlug,
  customer,
}: {
  orgSlug: string;
  customer?: { id: string } & Partial<Record<keyof CustomerInput, string | null>>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    const input = Object.fromEntries(
      [...formData.entries()].map(([k, v]) => [k, String(v)]),
    ) as CustomerInput;
    setError(null);
    startTransition(async () => {
      const result = customer
        ? await updateCustomer(orgSlug, { ...input, id: customer.id })
        : await createCustomer(orgSlug, input);
      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      setFieldErrors({});
      if (customer) router.refresh();
      else router.push(`/${orgSlug}/customers/${result.data.id}`);
    });
  }

  const f = (name: keyof CustomerInput) => ({
    id: name,
    name,
    defaultValue: customer?.[name] ?? "",
    "aria-invalid": !!fieldErrors[name],
  });
  const err = (name: string) => fieldErrors[name]?.[0];

  return (
    <form action={onSubmit} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Name" error={err("name")}>
          <Input {...f("name")} required autoFocus={!customer} />
        </Field>
        <Field id="company" label="Company" error={err("company")}>
          <Input {...f("company")} />
        </Field>
        <Field id="email" label="Email" error={err("email")}>
          <Input {...f("email")} type="email" />
        </Field>
        <Field id="phone" label="Phone" error={err("phone")}>
          <Input {...f("phone")} type="tel" />
        </Field>
      </div>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">Address</legend>
        <Field id="line1" label="Street" className="sm:col-span-2" error={err("line1")}>
          <Input {...f("line1")} autoComplete="street-address" />
        </Field>
        <Field id="city" label="City" error={err("city")}>
          <Input {...f("city")} />
        </Field>
        <Field id="state" label="State / region" error={err("state")}>
          <Input {...f("state")} />
        </Field>
        <Field id="postalCode" label="Postal code" error={err("postalCode")}>
          <Input {...f("postalCode")} />
        </Field>
        <Field id="country" label="Country" error={err("country")}>
          <Input {...f("country")} />
        </Field>
      </fieldset>
      <Field id="notes" label="Notes" error={err("notes")}>
        <Textarea {...f("notes")} rows={3} />
      </Field>
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : customer ? "Save changes" : "Create customer"}
      </Button>
    </form>
  );
}
