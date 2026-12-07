import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchiveButton } from "@/components/data/archive-button";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityList } from "@/features/activity/activity-list";
import { listEntityActivity } from "@/features/activity/queries";
import { setProductArchived } from "@/features/products/actions";
import { ProductForm } from "@/features/products/components/product-form";
import { StockAdjustForm } from "@/features/products/components/stock-adjust-form";
import { StockBadge } from "@/features/products/components/stock-badge";
import { getProduct, listStockMovements } from "@/features/products/queries";
import { getOrgSettings } from "@/features/settings/queries";
import { centsToInput, formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { requireMembership } from "@/lib/session";

const reasonLabel: Record<string, string> = {
  initial: "Opening stock",
  restock: "Restock",
  adjustment: "Count correction",
  damage: "Damaged / lost",
  sale: "Sale",
  return: "Return",
};

async function Product({ params }: { params: Promise<{ orgSlug: string; id: string }> }) {
  const { orgSlug, id } = await params;
  const { org, role } = await requireMembership(orgSlug);
  const product = await getProduct(org.id, id);
  if (!product) notFound();
  const [movements, activity, settings] = await Promise.all([
    listStockMovements(org.id, id),
    listEntityActivity(org.id, "product", id),
    getOrgSettings(org.id),
  ]);
  const archived = Boolean(product.archivedAt);
  const margin =
    product.priceCents > 0
      ? Math.round(((product.priceCents - product.costCents) / product.priceCents) * 100)
      : null;

  return (
    <>
      <PageHeader
        title={product.name}
        description={
          <span className="inline-flex items-center gap-2">
            <span className="font-mono text-xs">{product.sku}</span>
            <StockBadge qty={product.stockQty} threshold={product.lowStockThreshold} />
            {archived && <Badge variant="outline">Archived</Badge>}
          </span>
        }
        actions={
          can(role, { product: ["archive"] }) && (
            <ArchiveButton
              orgSlug={orgSlug}
              id={id}
              archived={archived}
              noun="product"
              action={setProductArchived}
            />
          )
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["In stock", String(product.stockQty)],
          ["Price", formatMoney(product.priceCents, settings.currency)],
          ["Margin", margin === null ? "—" : `${margin}%`],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {can(role, { product: ["update"] }) && (
            <Card>
              <CardHeader>
                <CardTitle>Details</CardTitle>
              </CardHeader>
              <CardContent>
                <ProductForm
                  orgSlug={orgSlug}
                  currency={settings.currency}
                  product={{
                    id,
                    name: product.name,
                    sku: product.sku,
                    description: product.description,
                    price: centsToInput(product.priceCents),
                    cost: centsToInput(product.costCents),
                    lowStockThreshold: String(product.lowStockThreshold),
                  }}
                />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Stock history</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground border-y text-left">
                  <tr>
                    <th className="px-6 py-2 font-medium">When</th>
                    <th className="px-6 py-2 font-medium">Reason</th>
                    <th className="hidden px-6 py-2 font-medium md:table-cell">By</th>
                    <th className="px-6 py-2 text-right font-medium">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-muted-foreground px-6 py-6 text-center">
                        No stock movements yet.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => (
                      <tr key={m.id} className="border-b last:border-0">
                        <td className="text-muted-foreground px-6 py-2">
                          {m.createdAt.toLocaleString("en-GB")}
                        </td>
                        <td className="px-6 py-2">
                          {reasonLabel[m.reason] ?? m.reason}
                          {m.note && <div className="text-muted-foreground text-xs">{m.note}</div>}
                        </td>
                        <td className="text-muted-foreground hidden px-6 py-2 md:table-cell">
                          {m.byName ?? "—"}
                        </td>
                        <td
                          className={`px-6 py-2 text-right tabular-nums ${m.qtyDelta > 0 ? "text-emerald-600" : "text-red-600"}`}
                        >
                          {m.qtyDelta > 0 ? "+" : ""}
                          {m.qtyDelta}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          {can(role, { stock: ["adjust"] }) && !archived && (
            <Card>
              <CardHeader>
                <CardTitle>Adjust stock</CardTitle>
              </CardHeader>
              <CardContent>
                <StockAdjustForm orgSlug={orgSlug} productId={id} />
              </CardContent>
            </Card>
          )}
          <ActivityList items={activity} />
        </div>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]/products/[id]">) {
  return (
    <>
      <Link
        href="../products"
        className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" /> Products
      </Link>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading product…</p>}>
        <Product params={params} />
      </Suspense>
    </>
  );
}
