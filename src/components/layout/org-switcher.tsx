"use client";

import { useRouter } from "next/navigation";
import { NativeSelect } from "@/components/ui/select";

export function OrgSwitcher({
  current,
  orgs,
}: {
  current: string;
  orgs: { slug: string; name: string }[];
}) {
  const router = useRouter();
  return (
    <NativeSelect
      aria-label="Switch organization"
      value={current}
      className="w-full"
      onChange={(e) =>
        e.target.value === "__new" ? router.push("/onboarding") : router.push(`/${e.target.value}`)
      }
    >
      {orgs.map((o) => (
        <option key={o.slug} value={o.slug}>
          {o.name}
        </option>
      ))}
      <option value="__new">+ New organization</option>
    </NativeSelect>
  );
}
