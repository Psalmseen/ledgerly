import { Badge } from "@/components/ui/badge";

/** Overdue is derived: an unpaid bill whose due date has passed. */
export function BillStatusBadge({
  status,
  dueAt,
  now = new Date(),
}: {
  status: "unpaid" | "paid" | "void";
  dueAt: Date;
  now?: Date;
}) {
  if (status === "paid") return <Badge variant="default">Paid</Badge>;
  if (status === "void") return <Badge variant="outline">Void</Badge>;
  if (dueAt < now) return <Badge variant="destructive">Overdue</Badge>;
  return <Badge variant="secondary">Unpaid</Badge>;
}
