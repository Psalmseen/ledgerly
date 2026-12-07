"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/data/field";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createProduct, updateProduct } from "@/features/products/actions";
import type { ProductInput } from "@/features/products/schemas";

type Errors = Record<string, string[] | undefined>;
type Values = Partial<Record<keyof ProductInput, string | null>>;

export function ProductForm({
  orgSlug,
  product,
  currency = "USD",
}: {
  orgSlug: string;
  product?: { id: string } & Values;
  currency?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    const input = Object.fromEntries(
      [...formData.entries()].map(([k, v]) => [k, String(v)]),
    ) as unknown as ProductInput;
    setError(null);
    startTransition(async () => {
      const result = product
        ? await updateProduct(orgSlug, { ...input, id: product.id })
        : await createProduct(orgSlug, input);
      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      setFieldErrors({});
      if (product) router.refresh();
      else router.push(`/${orgSlug}/products/${result.data.id}`);
    });
  }

  const f = (name: keyof ProductInput, fallback = "") => ({
    id: name,
    name,
    defaultValue: product?.[name] ?? fallback,
    "aria-invalid": !!fieldErrors[name],
  });
  const err = (name: string) => fieldErrors[name]?.[0];

  return (
    <form action={onSubmit} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Name" error={err("name")}>
          <Input {...f("name")} required autoFocus={!product} />
        </Field>
        <Field id="sku" label="SKU" error={err("sku")} hint="Unique code, e.g. TSHIRT-BLK-M">
          <Input {...f("sku")} required className="uppercase" />
        </Field>
        <Field id="price" label={`Price (${currency})`} error={err("price")}>
          <Input {...f("price")} inputMode="decimal" placeholder="0.00" required />
        </Field>
        <Field
          id="cost"
          label={`Cost (${currency})`}
          error={err("cost")}
          hint="What you pay; used for margins"
        >
          <Input {...f("cost", "0.00")} inputMode="decimal" placeholder="0.00" required />
        </Field>
        {!product && (
          <Field id="openingStock" label="Opening stock" error={err("openingStock")}>
            <Input {...f("openingStock", "0")} type="number" min={0} step={1} required />
          </Field>
        )}
        <Field
          id="lowStockThreshold"
          label="Low-stock alert at"
          error={err("lowStockThreshold")}
          hint="Flag the product when stock falls to this level"
        >
          <Input {...f("lowStockThreshold", "5")} type="number" min={0} step={1} required />
        </Field>
      </div>
      <Field id="description" label="Description" error={err("description")}>
        <Textarea {...f("description")} rows={3} />
      </Field>
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : product ? "Save changes" : "Create product"}
      </Button>
    </form>
  );
}
