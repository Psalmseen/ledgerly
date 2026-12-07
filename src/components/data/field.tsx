import { FormError } from "@/components/ui/form-error";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Label + control + first field error, with the right a11y wiring left to the control. */
export function Field({
  id,
  label,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && <p className="text-muted-foreground text-xs">{hint}</p>}
      <FormError message={error} />
    </div>
  );
}
