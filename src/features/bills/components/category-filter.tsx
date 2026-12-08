"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { NativeSelect } from "@/components/ui/select";
import { categoryLabel, expenseCategories } from "@/features/bills/schemas";

export function CategoryFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (
    <NativeSelect
      aria-label="Category"
      value={sp.get("category") ?? ""}
      onChange={(e) => {
        const next = new URLSearchParams(sp);
        if (e.target.value) next.set("category", e.target.value);
        else next.delete("category");
        next.delete("page");
        router.replace(`${pathname}?${next}`);
      }}
    >
      <option value="">All categories</option>
      {expenseCategories.map((c) => (
        <option key={c} value={c}>
          {categoryLabel[c]}
        </option>
      ))}
    </NativeSelect>
  );
}
