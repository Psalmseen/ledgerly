import { z } from "zod";

/** Top-level paths an organization slug must not shadow. */
export const RESERVED_SLUGS = new Set([
  "api",
  "app",
  "dashboard",
  "docs",
  "invite",
  "new",
  "onboarding",
  "settings",
  "sign-in",
  "sign-up",
  "sign-out",
  "_next",
]);

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export const slugSchema = z
  .string()
  .min(3, "Use at least 3 characters")
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and single dashes only")
  .refine((s) => !RESERVED_SLUGS.has(s), "That address is reserved");
