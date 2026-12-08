"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { OrgSwitcher } from "./org-switcher";
import { SidebarNav } from "./sidebar-nav";

type Props = {
  orgSlug: string;
  orgs: React.ComponentProps<typeof OrgSwitcher>["orgs"];
  finance: boolean;
};

/** The sidebar as a slide-over panel on small screens. */
export function MobileNav({ orgSlug, orgs, finance }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Menu />
      </Button>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="bg-background absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-6 overflow-y-auto border-r p-4 shadow-xl">
            <div className="flex items-center justify-between">
              <Link
                href={`/${orgSlug}`}
                onClick={() => setOpen(false)}
                className="px-3 text-sm font-semibold tracking-wide uppercase"
              >
                Ledgerly
              </Link>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
              >
                <X />
              </Button>
            </div>
            <OrgSwitcher current={orgSlug} orgs={orgs} />
            <SidebarNav finance={finance} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
