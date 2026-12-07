import { Badge } from "@/components/ui/badge";
import { invoiceStatusLabel, type InvoiceDisplayStatus } from "@/lib/documents";

const variant = {
  open: "secondary",
  partially_paid: "warning",
  overdue: "destructive",
  paid: "default",
  void: "outline",
} as const;

export function InvoiceStatusBadge({ status }: { status: InvoiceDisplayStatus }) {
  return <Badge variant={variant[status]}>{invoiceStatusLabel[status]}</Badge>;
}
