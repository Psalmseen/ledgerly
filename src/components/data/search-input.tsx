"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";

/** Debounced search box that keeps `?q=` in the URL and resets to page 1. */
export function SearchInput({ placeholder }: { placeholder: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(searchParams.get("q") ?? "");
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (value === (searchParams.get("q") ?? "")) return;
    const t = setTimeout(() => {
      const sp = new URLSearchParams(searchParams);
      if (value) sp.set("q", value);
      else sp.delete("q");
      sp.delete("page");
      startTransition(() => router.replace(`${pathname}?${sp}`));
    }, 300);
    return () => clearTimeout(t);
  }, [value, pathname, router, searchParams]);

  return (
    <div className="relative w-full sm:max-w-xs">
      <Search className="text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden />
      <Input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="pl-8"
      />
    </div>
  );
}
