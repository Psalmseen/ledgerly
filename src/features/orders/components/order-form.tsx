"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Field } from "@/components/data/field";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createOrder } from "@/features/orders/actions";
import { orderTotals } from "@/lib/documents";
import { formatMoney } from "@/lib/money";

type Product = { id: string; name: string; sku: string; priceCents: number; stockQty: number };
type Customer = { id: string; name: string; company: string | null };
type Line = { key: number; productId: string; quantity: string };

export function OrderForm({
  orgSlug,
  customers,
  products,
  taxRateBps,
  currency,
  defaultCustomerId,
}: {
  orgSlug: string;
  customers: Customer[];
  products: Product[];
  taxRateBps: number;
  currency: string;
  defaultCustomerId?: string;
}) {
  const router = useRouter();
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? "");
  const [lines, setLines] = useState<Line[]>([{ key: 0, productId: "", quantity: "1" }]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const priced = lines
    .map((l) => ({
      ...l,
      product: productById.get(l.productId),
      qty: Math.max(0, Math.floor(Number(l.quantity) || 0)),
    }))
    .filter((l) => l.product);
  const totals = orderTotals(
    priced.map((l) => ({ quantity: l.qty, unitPriceCents: l.product!.priceCents })),
    taxRateBps,
  );
  const money = (c: number) => formatMoney(c, currency);
  const usedIds = new Set(lines.map((l) => l.productId));

  function update(key: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createOrder(orgSlug, {
        customerId,
        notes,
        lines: lines
          .filter((l) => l.productId)
          .map((l) => ({ productId: l.productId, quantity: l.quantity })),
      });
      if (!result.ok) {
        setError(result.fieldErrors?.lines?.[0] ?? result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      router.push(`/${orgSlug}/orders/${result.data.id}`);
    });
  }

  if (customers.length === 0 || products.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Add at least one customer and one product before creating an order.
      </p>
    );
  }

  return (
    <form action={submit} className="space-y-6">
      <Field
        id="customerId"
        label="Customer"
        error={fieldErrors.customerId?.[0]}
        className="max-w-md"
      >
        <NativeSelect
          id="customerId"
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
          className="w-full"
          required
        >
          <option value="" disabled>
            Choose a customer…
          </option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.company ? ` (${c.company})` : ""}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Items</legend>
        {lines.map((line, i) => {
          const p = productById.get(line.productId);
          const qty = Number(line.quantity) || 0;
          return (
            <div
              key={line.key}
              className="grid grid-cols-[1fr_6rem_auto] items-end gap-2 sm:grid-cols-[1fr_6rem_8rem_auto]"
            >
              <div className="space-y-1">
                <label htmlFor={`product-${line.key}`} className="sr-only">
                  Product {i + 1}
                </label>
                <NativeSelect
                  id={`product-${line.key}`}
                  aria-label={`Product ${i + 1}`}
                  value={line.productId}
                  onChange={(e) => update(line.key, { productId: e.target.value })}
                  className="w-full"
                >
                  <option value="">Choose a product…</option>
                  {products.map((prod) => (
                    <option
                      key={prod.id}
                      value={prod.id}
                      disabled={usedIds.has(prod.id) && prod.id !== line.productId}
                    >
                      {prod.name} · {prod.sku} · {money(prod.priceCents)} ({prod.stockQty} in stock)
                    </option>
                  ))}
                </NativeSelect>
                {p && qty > p.stockQty && (
                  <p className="text-xs text-amber-600">
                    Only {p.stockQty} in stock; you can save but not confirm.
                  </p>
                )}
              </div>
              <Input
                aria-label={`Quantity ${i + 1}`}
                type="number"
                min={1}
                step={1}
                value={line.quantity}
                onChange={(e) => update(line.key, { quantity: e.target.value })}
              />
              <div className="hidden py-2 text-right text-sm tabular-nums sm:block">
                {p ? money(p.priceCents * Math.max(0, qty)) : "—"}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove item ${i + 1}`}
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
              >
                <Trash2 />
              </Button>
            </div>
          );
        })}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setLines((ls) => [
              ...ls,
              { key: Math.max(...ls.map((l) => l.key)) + 1, productId: "", quantity: "1" },
            ])
          }
        >
          <Plus /> Add item
        </Button>
      </fieldset>

      <dl className="ml-auto w-full max-w-xs space-y-1 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd className="tabular-nums">{money(totals.subtotalCents)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">
            Tax ({(taxRateBps / 100).toFixed(2).replace(/\.00$/, "")}%)
          </dt>
          <dd className="tabular-nums">{money(totals.taxCents)}</dd>
        </div>
        <div className="flex justify-between border-t pt-1 font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{money(totals.totalCents)}</dd>
        </div>
      </dl>

      <Field id="notes" label="Notes (optional)">
        <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      </Field>

      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save draft order"}
      </Button>
    </form>
  );
}
