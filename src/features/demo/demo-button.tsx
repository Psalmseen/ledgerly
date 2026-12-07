"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { startDemo } from "./actions";

function Submit({
  label,
  variant,
}: {
  label: string;
  variant: "default" | "outline" | "secondary";
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size="lg"
      variant={variant}
      disabled={pending}
      className="w-full sm:w-auto"
    >
      {pending ? "Opening demo…" : label}
    </Button>
  );
}

export function DemoButton({
  label = "Explore the live demo",
  variant = "secondary",
}: {
  label?: string;
  variant?: "default" | "outline" | "secondary";
}) {
  return (
    <form action={startDemo}>
      <Submit label={label} variant={variant} />
    </form>
  );
}
