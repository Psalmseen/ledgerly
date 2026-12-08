/** Display numbers: order #0042, invoice INV-0042. */
export const formatOrderNumber = (n: number) => `#${String(n).padStart(4, "0")}`;
export const formatPurchaseNumber = (n: number) => `PO-${String(n).padStart(4, "0")}`;
export const formatInvoiceNumber = (n: number, prefix = "INV-") =>
  `${prefix}${String(n).padStart(4, "0")}`;

export type InvoiceDisplayStatus = "open" | "partially_paid" | "overdue" | "paid" | "void";

/** Overdue and partially paid are derived at read time, never stored. */
export function invoiceDisplayStatus(
  inv: {
    status: "open" | "paid" | "void";
    dueAt: Date;
    totalCents: number;
    amountPaidCents: number;
  },
  now = new Date(),
): InvoiceDisplayStatus {
  if (inv.status !== "open") return inv.status;
  if (inv.dueAt < now) return "overdue";
  if (inv.amountPaidCents > 0) return "partially_paid";
  return "open";
}

export const invoiceStatusLabel: Record<InvoiceDisplayStatus, string> = {
  open: "Open",
  partially_paid: "Partially paid",
  overdue: "Overdue",
  paid: "Paid",
  void: "Void",
};

export function orderTotals(
  lines: { quantity: number; unitPriceCents: number }[],
  taxRateBps: number,
) {
  const subtotalCents = lines.reduce((sum, l) => sum + l.quantity * l.unitPriceCents, 0);
  const taxCents = Math.round((subtotalCents * taxRateBps) / 10_000);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}
