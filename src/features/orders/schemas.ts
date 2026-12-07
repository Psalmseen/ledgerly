import { z } from "zod";
import { optionalText } from "@/lib/form-schemas";

export const orderLineSchema = z.object({
  productId: z.string().min(1, "Pick a product"),
  quantity: z.coerce.number().int("Whole numbers only").min(1, "At least 1").max(10_000),
});

export const createOrderSchema = z.object({
  customerId: z.string().min(1, "Pick a customer"),
  notes: optionalText(1000),
  lines: z
    .array(orderLineSchema)
    .min(1, "Add at least one product")
    .max(100)
    .refine((lines) => new Set(lines.map((l) => l.productId)).size === lines.length, {
      message: "Each product can only appear once; change its quantity instead",
    }),
});

export type CreateOrderInput = z.input<typeof createOrderSchema>;

export const orderIdSchema = z.object({ orderId: z.string().min(1) });

export const orderSortable = ["number", "createdAt", "total"] as const;
export const orderStatuses = ["draft", "confirmed", "fulfilled", "cancelled"] as const;
