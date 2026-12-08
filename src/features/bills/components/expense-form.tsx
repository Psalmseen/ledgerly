"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/data/field";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { createBill } from "@/features/bills/actions";
import { categoryLabel, manualCategories, type CreateBillInput } from "@/features/bills/schemas";
import { paymentMethodLabel, paymentMethods } from "@/features/invoices/schemas";

const today = () => new Date().toISOString().slice(0, 10);

export function ExpenseForm({
  orgSlug,
  suppliers,
}: {
  orgSlug: string;
  suppliers: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [paid, setPaid] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();
  const err = (k: string) => fieldErrors[k]?.[0];

  function onSubmit(fd: FormData) {
    const input = Object.fromEntries(
      [...fd.entries()].map(([k, v]) => [k, String(v)]),
    ) as unknown as CreateBillInput;
    setError(null);
    startTransition(async () => {
      const result = await createBill(orgSlug, { ...input, paid });
      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      router.push(`/${orgSlug}/expenses/${result.data.id}`);
    });
  }

  return (
    <form action={onSubmit} className="max-w-2xl space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="description"
          label="Description"
          error={err("description")}
          className="sm:col-span-2"
        >
          <Input
            id="description"
            name="description"
            required
            autoFocus
            placeholder="December rent"
          />
        </Field>
        <Field id="category" label="Category" error={err("category")}>
          <NativeSelect id="category" name="category" defaultValue="" required className="w-full">
            <option value="" disabled>
              Choose…
            </option>
            {manualCategories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel[c]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="amount" label="Amount" error={err("amount")}>
          <Input id="amount" name="amount" inputMode="decimal" placeholder="0.00" required />
        </Field>
        <Field id="supplierId" label="Supplier (optional)" error={err("supplierId")}>
          <NativeSelect id="supplierId" name="supplierId" defaultValue="" className="w-full">
            <option value="">None</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="incurredOn" label="Date" error={err("incurredOn")}>
          <Input
            id="incurredOn"
            name="incurredOn"
            type="date"
            defaultValue={today()}
            max={today()}
            required
          />
        </Field>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={paid}
          onChange={(e) => setPaid(e.target.checked)}
          className="size-4"
        />
        Already paid
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        {paid ? (
          <Field id="method" label="Paid by" error={err("method")}>
            <NativeSelect id="method" name="method" defaultValue="bank_transfer" className="w-full">
              {paymentMethods.map((m) => (
                <option key={m} value={m}>
                  {paymentMethodLabel[m]}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : (
          <Field id="dueOn" label="Due date" error={err("dueOn")}>
            <Input id="dueOn" name="dueOn" type="date" />
          </Field>
        )}
        <Field id="reference" label="Reference (optional)" error={err("reference")}>
          <Input id="reference" name="reference" placeholder="Receipt or invoice number" />
        </Field>
      </div>

      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Record expense"}
      </Button>
    </form>
  );
}
