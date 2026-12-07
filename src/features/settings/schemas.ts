import { z } from "zod";

export const currencies = [
  "USD",
  "EUR",
  "GBP",
  "NGN",
  "GHS",
  "KES",
  "ZAR",
  "CAD",
  "AUD",
  "INR",
] as const;

export const settingsSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters").max(80),
  currency: z.enum(currencies),
  taxRate: z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a percentage like 7.5")
    .transform((v) => Math.round(Number(v) * 100))
    .refine((bps) => bps <= 10_000, "Tax can't be over 100%"),
  invoicePrefix: z
    .string()
    .trim()
    .max(10)
    .regex(/^[A-Za-z0-9-_/]*$/, "Letters, numbers, - _ / only"),
  paymentTermsDays: z.coerce.number().int("Whole days only").min(0).max(365, "At most 365 days"),
});

export type SettingsInput = z.input<typeof settingsSchema>;
