"use client";

import {
  BarChart3,
  Boxes,
  FileText,
  LayoutDashboard,
  Settings,
  ShoppingCart,
  UserCog,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "", label: "Overview", icon: LayoutDashboard, ready: true },
  { href: "/customers", label: "Customers", icon: Users, ready: false },
  { href: "/products", label: "Products", icon: Boxes, ready: false },
  { href: "/orders", label: "Orders", icon: ShoppingCart, ready: false },
  { href: "/invoices", label: "Invoices", icon: FileText, ready: false },
  { href: "/reports", label: "Reports", icon: BarChart3, ready: false },
  { href: "/staff", label: "Staff", icon: UserCog, ready: true },
  { href: "/settings", label: "Settings", icon: Settings, ready: false },
];

export function SidebarNav() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon, ready }) => {
        const full = `/${orgSlug}${href}`;
        const active = href === "" ? pathname === full : pathname.startsWith(full);
        if (!ready) {
          return (
            <span
              key={label}
              className="text-muted-foreground/60 flex items-center gap-3 rounded-md px-3 py-2 text-sm"
              title="Coming in a later phase"
            >
              <Icon className="size-4" aria-hidden />
              {label}
              <span className="ml-auto text-[10px] tracking-wide uppercase">Soon</span>
            </span>
          );
        }
        return (
          <Link
            key={label}
            href={full}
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
    </nav>
  );
}
