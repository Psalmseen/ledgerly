import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { withParams } from "@/lib/url";

type SP = Record<string, string | string[] | undefined>;

export function SortHeader({
  label,
  column,
  pathname,
  searchParams,
  sort,
  className,
}: {
  label: string;
  column: string;
  pathname: string;
  searchParams: SP;
  sort: { key: string; desc: boolean };
  className?: string;
}) {
  const active = sort.key === column;
  const next = active && !sort.desc ? `-${column}` : column;
  return (
    <th
      className={cn("px-4 py-2 font-medium", className)}
      aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}
    >
      <Link
        href={withParams(pathname, searchParams, { sort: next, page: null })}
        className="inline-flex items-center gap-1 hover:underline"
      >
        {label}
        {active && (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </Link>
    </th>
  );
}

export function StatusTabs({
  pathname,
  searchParams,
  current,
  tabs,
}: {
  pathname: string;
  searchParams: SP;
  current: string;
  tabs: { value: string; label: string }[];
}) {
  return (
    <nav className="bg-muted inline-flex rounded-md p-1 text-sm" aria-label="Filter">
      {tabs.map((t) => (
        <Link
          key={t.value}
          href={withParams(pathname, searchParams, {
            status: t.value === "active" ? null : t.value,
            page: null,
          })}
          aria-current={current === t.value ? "page" : undefined}
          className={cn(
            "rounded px-3 py-1",
            current === t.value ? "bg-background font-medium shadow-xs" : "text-muted-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function Pagination({
  pathname,
  searchParams,
  page,
  pageSize,
  total,
}: {
  pathname: string;
  searchParams: SP;
  page: number;
  pageSize: number;
  total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const link = (p: number) => withParams(pathname, searchParams, { page: p === 1 ? null : p });
  const disabled = "pointer-events-none opacity-50";
  return (
    <div className="text-muted-foreground flex items-center justify-between gap-4 text-sm">
      <span>
        {from}–{to} of {total}
      </span>
      <div className="flex gap-2">
        <Link
          href={link(page - 1)}
          aria-disabled={page <= 1}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), page <= 1 && disabled)}
        >
          Previous
        </Link>
        <Link
          href={link(page + 1)}
          aria-disabled={page >= pages}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            page >= pages && disabled,
          )}
        >
          Next
        </Link>
      </div>
    </div>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="text-muted-foreground px-4 py-12 text-center">
        {children}
      </td>
    </tr>
  );
}
