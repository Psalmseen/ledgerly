import { Badge } from "@/components/ui/badge";

export function StockBadge({ qty, threshold }: { qty: number; threshold: number }) {
  if (qty === 0) return <Badge variant="destructive">Out of stock</Badge>;
  if (qty <= threshold) return <Badge variant="warning">Low stock</Badge>;
  return null;
}
