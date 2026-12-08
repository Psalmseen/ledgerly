import { z } from "zod";
import { paymentMethods } from "@/features/invoices/schemas";
import { moneyField, optionalText } from "@/lib/form-schemas";

export const expenseCategories = [
  "inventory",
  "rent",
  "payroll",
  "utilities",
  "marketing",
  "software",
  "shipping",
  "professional",
  "other",
] as const;
export type ExpenseCategory = (typeof expenseCategories)[number];

export const categoryLabel: Record<ExpenseCategory, string> = {
  inventory: "Stock purchases",
  rent: "Rent",
  payroll: "Salaries and wages",
  utilities: "Utilities",
  marketing: "Marketing",
  software: "Software",
  shipping: "Shipping",
  professional: "Professional fees",
  other: "Other",
};

/** Categories you can pick by hand; stock purchases come from purchase orders. */
export const manualCategories = expenseCategories.filter((c) => c !== "inventory");

const pastDate = (label: string) =>
  z.iso
    .date(`Pick ${label}`)
    .refine((d) => new Date(`${d}T00:00:00Z`) <= new Date(), "That date is in the future");

export const createBillSchema = z
  .object({
    category: z.enum(manualCategories as [ExpenseCategory, ...ExpenseCategory[]], {
      error: "Pick a category",
    }),
    supplierId: z
      .string()
      .optional()
      .transform((v) => v || null),
    description: z.string().trim().min(1, "Describe the expense").max(200),
    amount: moneyField("Amount").refine((c) => c > 0, "Amount must be more than zero"),
    incurredOn: pastDate("a date"),
    dueOn: z.union([z.literal(""), z.iso.date("Pick a date")]).optional(),
    paid: z
      .union([z.boolean(), z.literal("on"), z.literal("")])
      .optional()
      .transform((v) => v === true || v === "on"),
    method: z.enum(paymentMethods).optional(),
    reference: optionalText(120),
  })
  .refine((v) => !v.paid || v.method, { message: "How was it paid?", path: ["method"] })
  .refine((v) => !v.dueOn || v.dueOn >= v.incurredOn, {
    message: "Due date can't be before the expense date",
    path: ["dueOn"],
  });

export type CreateBillInput = z.input<typeof createBillSchema>;

export const payBillSchema = z.object({
  billId: z.string().min(1),
  paidOn: pastDate("the payment date"),
  method: z.enum(paymentMethods),
  reference: optionalText(120),
});

export const billIdSchema = z.object({ billId: z.string().min(1) });

export const billFilters = ["all", "unpaid", "overdue", "paid", "void"] as const;
export const billSortable = ["incurredAt", "dueAt", "amount"] as const;
