import { Badge } from "@/components/ui/badge";

const styles = {
  ordered: { variant: "secondary", label: "Ordered" },
  received: { variant: "default", label: "Received" },
  cancelled: { variant: "destructive", label: "Cancelled" },
} as const;

export function PurchaseStatusBadge({ status }: { status: keyof typeof styles }) {
  const s = styles[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}
