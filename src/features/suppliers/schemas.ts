import { z } from "zod";
import { optionalText } from "@/lib/form-schemas";

export const supplierSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160),
  contactName: optionalText(120),
  email: z
    .union([z.literal(""), z.email("Enter a valid email")])
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null)),
  phone: optionalText(40),
  notes: optionalText(2000),
});

export type SupplierInput = z.input<typeof supplierSchema>;

export const supplierSortable = ["name", "createdAt"] as const;
