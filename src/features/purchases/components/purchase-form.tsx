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
import { createPurchase } from "@/features/purchases/actions";
import { centsToInput, formatMoney, parseMoneyInput } from "@/lib/money";

type Product = {
  id: string;
  name: string;
  sku: string;
  costCents: number;
  stockQty: number;
  lowStockThreshold: number;
};
type Supplier = { id: string; name: string };
type Line = { key: number; productId: string; quantity: string; unitCost: string };

export function PurchaseForm({
  orgSlug,
  suppliers,
  products,
  currency,
  defaultProductId,
}: {
  orgSlug: string;
  suppliers: Supplier[];
  products: Product[];
  currency: string;
  defaultProductId?: string;
}) {
  const router = useRouter();
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const first = defaultProductId ? productById.get(defaultProductId) : undefined;
  const [supplierId, setSupplierId] = useState("");
  const [expectedOn, setExpectedOn] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([
    {
      key: 0,
      productId: first?.id ?? "",
      quantity: first ? String(Math.max(1, first.lowStockThreshold * 3 - first.stockQty)) : "1",
      unitCost: first ? centsToInput(first.costCents) : "",
    },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();
  const money = (c: number) => formatMoney(c, currency);
  const usedIds = new Set(lines.map((l) => l.productId));

  const lineTotal = (l: Line) =>
    (parseMoneyInput(l.unitCost) ?? 0) * Math.max(0, Math.floor(Number(l.quantity) || 0));
  const total = lines.filter((l) => l.productId).reduce((s, l) => s + lineTotal(l), 0);

  function update(key: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createPurchase(orgSlug, {
        supplierId,
        expectedOn,
        notes,
        lines: lines
          .filter((l) => l.productId)
          .map((l) => ({ productId: l.productId, quantity: l.quantity, unitCost: l.unitCost })),
      });
      if (!result.ok) {
        const lineError = Object.entries(result.fieldErrors ?? {}).find(([k]) =>
          k.startsWith("lines"),
        )?.[1]?.[0];
        setError(lineError ?? result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      router.push(`/${orgSlug}/purchases/${result.data.id}`);
    });
  }

  if (suppliers.length === 0 || products.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Add at least one supplier and one product before ordering stock.
      </p>
    );
  }

  return (
    <form action={submit} className="space-y-6">
      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <Field id="supplierId" label="Supplier" error={fieldErrors.supplierId?.[0]}>
          <NativeSelect
            id="supplierId"
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            className="w-full"
            required
          >
            <option value="" disabled>
              Choose a supplier…
            </option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="expectedOn" label="Expected (optional)" error={fieldErrors.expectedOn?.[0]}>
          <Input
            id="expectedOn"
            type="date"
            value={expectedOn}
            onChange={(e) => setExpectedOn(e.target.value)}
          />
        </Field>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Items</legend>
        <div className="text-muted-foreground hidden grid-cols-[1fr_6rem_8rem_8rem_auto] gap-2 text-xs sm:grid">
          <span>Product</span>
          <span>Qty</span>
          <span>Unit cost</span>
          <span className="text-right">Amount</span>
          <span className="w-9" />
        </div>
        {lines.map((line, i) => (
          <div
            key={line.key}
            className="grid grid-cols-[1fr_5rem_6rem_auto] items-center gap-2 sm:grid-cols-[1fr_6rem_8rem_8rem_auto]"
          >
            <NativeSelect
              aria-label={`Product ${i + 1}`}
              value={line.productId}
              onChange={(e) => {
                const p = productById.get(e.target.value);
                update(line.key, {
                  productId: e.target.value,
                  unitCost: p && !line.unitCost ? centsToInput(p.costCents) : line.unitCost,
                });
              }}
              className="w-full"
            >
              <option value="">Choose a product…</option>
              {products.map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  disabled={usedIds.has(p.id) && p.id !== line.productId}
                >
                  {p.name} · {p.sku} ({p.stockQty} in stock)
                </option>
              ))}
            </NativeSelect>
            <Input
              aria-label={`Quantity ${i + 1}`}
              type="number"
              min={1}
              step={1}
              value={line.quantity}
              onChange={(e) => update(line.key, { quantity: e.target.value })}
            />
            <Input
              aria-label={`Unit cost ${i + 1}`}
              inputMode="decimal"
              placeholder="0.00"
              value={line.unitCost}
              onChange={(e) => update(line.key, { unitCost: e.target.value })}
            />
            <div className="hidden text-right text-sm tabular-nums sm:block">
              {line.productId ? money(lineTotal(line)) : "—"}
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
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setLines((ls) => [
              ...ls,
              {
                key: Math.max(...ls.map((l) => l.key)) + 1,
                productId: "",
                quantity: "1",
                unitCost: "",
              },
            ])
          }
        >
          <Plus /> Add item
        </Button>
      </fieldset>

      <div className="ml-auto flex max-w-xs justify-between border-t pt-2 text-sm font-semibold">
        <span>Total</span>
        <span className="tabular-nums">{money(total)}</span>
      </div>

      <Field id="notes" label="Notes (optional)">
        <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      </Field>

      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Place purchase order"}
      </Button>
    </form>
  );
}
