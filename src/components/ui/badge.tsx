import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium", {
  variants: {
    variant: {
      default: "bg-primary text-primary-foreground",
      secondary: "bg-secondary text-secondary-foreground",
      outline: "border",
      warning: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
      destructive: "bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200",
    },
  },
  defaultVariants: { variant: "secondary" },
});

export function Badge({
  className,
  variant,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
