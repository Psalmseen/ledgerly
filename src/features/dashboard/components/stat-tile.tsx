import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatTile({
  label,
  value,
  sub,
  delta,
  href,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  delta?: { pct: number; vs: string; upIsGood?: boolean } | null;
  href?: string;
  tone?: "warning" | "critical";
}) {
  const good = delta ? delta.pct >= 0 === (delta.upIsGood ?? true) : false;
  const body = (
    <Card className={cn("h-full transition-colors", href && "hover:bg-muted/40")}>
      <CardHeader className="pb-2">
        <p className="text-muted-foreground text-sm">{label}</p>
      </CardHeader>
      <CardContent className="space-y-1">
        <p
          className={cn(
            "text-2xl font-semibold",
            tone === "critical" && "text-red-600 dark:text-red-400",
            tone === "warning" && "text-amber-600 dark:text-amber-400",
          )}
        >
          {value}
        </p>
        {delta && Number.isFinite(delta.pct) && (
          <p className="text-muted-foreground flex items-center gap-1 text-xs">
            <span
              className={cn(
                "inline-flex items-center font-medium",
                good ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400",
              )}
            >
              {delta.pct >= 0 ? (
                <ArrowUpRight className="size-3" aria-hidden />
              ) : (
                <ArrowDownRight className="size-3" aria-hidden />
              )}
              {Math.abs(delta.pct).toFixed(0)}%
            </span>
            vs {delta.vs}
          </p>
        )}
        {sub && <p className="text-muted-foreground text-xs">{sub}</p>}
      </CardContent>
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}
