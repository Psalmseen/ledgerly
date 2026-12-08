"use client";

import {
  Boxes,
  FileText,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  UserCog,
  Users,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: typeof Users; finance?: boolean };

const groups: { label: string | null; items: Item[] }[] = [
  { label: null, items: [{ href: "", label: "Overview", icon: LayoutDashboard }] },
  {
    label: "Sales",
    items: [
      { href: "/customers", label: "Customers", icon: Users },
      { href: "/orders", label: "Orders", icon: ShoppingCart },
      { href: "/invoices", label: "Invoices", icon: FileText },
    ],
  },
  {
    label: "Inventory",
    items: [
      { href: "/products", label: "Products", icon: Boxes },
      { href: "/purchases", label: "Purchases", icon: Warehouse, finance: true },
      { href: "/suppliers", label: "Suppliers", icon: Truck, finance: true },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/expenses", label: "Expenses", icon: Receipt, finance: true },
      { href: "/profit", label: "Profit & loss", icon: PiggyBank, finance: true },
    ],
  },
  {
    label: "Team",
    items: [
      { href: "/staff", label: "Staff", icon: UserCog },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

/** `finance` shows money-out and profit pages (managers and up). */
export function SidebarNav({
  finance = false,
  onNavigate,
}: {
  finance?: boolean;
  onNavigate?: () => void;
}) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-4">
      {groups.map((g) => {
        const items = g.items.filter((i) => finance || !i.finance);
        if (!items.length) return null;
        return (
          <div key={g.label ?? "main"} className="flex flex-col gap-1">
            {g.label && (
              <div className="text-muted-foreground px-3 pb-1 text-[11px] font-medium tracking-wide uppercase">
                {g.label}
              </div>
            )}
            {items.map(({ href, label, icon: Icon }) => {
              const full = `/${orgSlug}${href}`;
              const active = href === "" ? pathname === full : pathname.startsWith(full);
              return (
                <Link
                  key={label}
                  href={full}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                    active ? "bg-accent text-accent-foreground font-medium" : "hover:bg-accent/60",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
