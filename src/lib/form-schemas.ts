import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";

/** Optional text field: trims, and turns "" into null. */
export const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

/** Money typed as text, stored as integer cents. */
export const moneyField = (label: string) =>
  z.union([z.string(), z.number()]).transform((v, ctx) => {
    const cents = parseMoneyInput(v);
    if (cents === undefined || cents < 0) {
      ctx.addIssue({ code: "custom", message: `${label} must be an amount like 12.50` });
      return z.NEVER;
    }
    return cents;
  });

export const intField = (label: string, min = 0) =>
  z.coerce
    .number({ error: `${label} must be a whole number` })
    .int(`${label} must be a whole number`)
    .min(min, `${label} can't be below ${min}`)
    .max(1_000_000);
