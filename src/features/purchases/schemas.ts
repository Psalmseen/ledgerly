import { z } from "zod";
import { moneyField, optionalText } from "@/lib/form-schemas";

export const purchaseLineSchema = z.object({
  productId: z.string().min(1, "Pick a product"),
  quantity: z.coerce.number().int("Whole numbers only").min(1, "At least 1").max(100_000),
  unitCost: moneyField("Unit cost"),
});

export const createPurchaseSchema = z.object({
  supplierId: z.string().min(1, "Pick a supplier"),
  expectedOn: z
    .union([z.literal(""), z.iso.date("Pick a date")])
    .optional()
    .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null)),
  notes: optionalText(1000),
  lines: z
    .array(purchaseLineSchema)
    .min(1, "Add at least one product")
    .max(100)
    .refine((lines) => new Set(lines.map((l) => l.productId)).size === lines.length, {
      message: "Each product can only appear once; change its quantity instead",
    }),
});

export type CreatePurchaseInput = z.input<typeof createPurchaseSchema>;

export const purchaseIdSchema = z.object({ purchaseId: z.string().min(1) });

export const purchaseSortable = ["number", "createdAt", "total"] as const;
export const purchaseStatuses = ["ordered", "received", "cancelled"] as const;

/** Days a supplier gives us to pay a bill raised on receipt. */
export const SUPPLIER_TERMS_DAYS = 30;
