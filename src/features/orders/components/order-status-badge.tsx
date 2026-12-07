import { Badge } from "@/components/ui/badge";

const styles = {
  draft: { variant: "outline", label: "Draft" },
  confirmed: { variant: "secondary", label: "Confirmed" },
  fulfilled: { variant: "default", label: "Fulfilled" },
  cancelled: { variant: "destructive", label: "Cancelled" },
} as const;

export function OrderStatusBadge({ status }: { status: keyof typeof styles }) {
  const s = styles[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}
