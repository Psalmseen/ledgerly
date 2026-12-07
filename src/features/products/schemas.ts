import { z } from "zod";
import { intField, moneyField, optionalText } from "@/lib/form-schemas";

export const productSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160),
  sku: z
    .string()
    .trim()
    .min(1, "SKU is required")
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/, "Letters, numbers, dots, dashes and underscores only")
    .transform((s) => s.toUpperCase()),
  description: optionalText(2000),
  price: moneyField("Price"),
  cost: moneyField("Cost"),
  lowStockThreshold: intField("Low-stock alert"),
});

export const createProductSchema = productSchema.extend({
  openingStock: intField("Opening stock"),
});

export type ProductInput = z.input<typeof createProductSchema>;

export const stockAdjustmentReasons = ["restock", "adjustment", "damage", "return"] as const;

export const adjustStockSchema = z.object({
  productId: z.string().min(1),
  qtyDelta: z.coerce
    .number({ error: "Enter a whole number" })
    .int("Enter a whole number")
    .refine((n) => n !== 0, "Change can't be zero")
    .refine((n) => Math.abs(n) <= 100_000, "That's too many at once"),
  reason: z.enum(stockAdjustmentReasons),
  note: optionalText(300),
});

export const productSortable = ["name", "sku", "price", "stock", "createdAt"] as const;
