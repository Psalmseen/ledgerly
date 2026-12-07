import { z } from "zod";
import { moneyField, optionalText } from "@/lib/form-schemas";

export const paymentMethods = ["bank_transfer", "card", "cash", "other"] as const;

export const paymentMethodLabel: Record<(typeof paymentMethods)[number], string> = {
  bank_transfer: "Bank transfer",
  card: "Card",
  cash: "Cash",
  other: "Other",
};

export const recordPaymentSchema = z.object({
  invoiceId: z.string().min(1),
  amount: moneyField("Amount").refine((c) => c > 0, "Amount must be more than zero"),
  method: z.enum(paymentMethods),
  paidOn: z.iso
    .date("Pick a date")
    .refine((d) => new Date(`${d}T00:00:00Z`) <= new Date(), "Payment date can't be in the future"),
  reference: optionalText(120),
});

export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;

export const invoiceIdSchema = z.object({ invoiceId: z.string().min(1) });
export const fromOrderSchema = z.object({ orderId: z.string().min(1) });

export const invoiceFilters = ["all", "open", "overdue", "paid", "void"] as const;
export const invoiceSortable = ["number", "issuedAt", "dueAt", "total"] as const;
