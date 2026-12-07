import { z } from "zod";
import { optionalText } from "@/lib/form-schemas";

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z
    .union([z.literal(""), z.email("Enter a valid email")])
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null)),
  phone: optionalText(40),
  company: optionalText(120),
  line1: optionalText(200),
  city: optionalText(100),
  state: optionalText(100),
  postalCode: optionalText(20),
  country: optionalText(100),
  notes: optionalText(2000),
});

export type CustomerInput = z.input<typeof customerSchema>;

export const customerSortable = ["name", "email", "createdAt"] as const;
