"use client";

import {
  Boxes,
  FileText,
  LayoutDashboard,
  PiggyBank,
  Plus,
  Receipt,
  Search,
  Settings,
  ShoppingCart,
  Truck,
  UserCog,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { SearchHit } from "@/features/search/queries";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  group: string;
  title: string;
  detail?: string | null;
  href: string;
  icon: LucideIcon;
};

const kindIcon: Record<SearchHit["kind"], LucideIcon> = {
  customer: Users,
  product: Boxes,
  order: ShoppingCart,
  invoice: FileText,
};
const kindGroup: Record<SearchHit["kind"], string> = {
  customer: "Customers",
  product: "Products",
  order: "Orders",
  invoice: "Invoices",
};

function staticItems(slug: string, finance: boolean): Item[] {
  const b = `/${slug}`;
  const money: Item[] = finance
    ? [
        {
          id: "p-purchases",
          group: "Go to",
          title: "Purchases",
          href: `${b}/purchases`,
          icon: Warehouse,
        },
        {
          id: "p-suppliers",
          group: "Go to",
          title: "Suppliers",
          href: `${b}/suppliers`,
          icon: Truck,
        },
        {
          id: "p-expenses",
          group: "Go to",
          title: "Expenses",
          href: `${b}/expenses`,
          icon: Receipt,
        },
        {
          id: "p-profit",
          group: "Go to",
          title: "Profit & loss",
          href: `${b}/profit`,
          icon: PiggyBank,
        },
        {
          id: "n-expense",
          group: "Create",
          title: "Record expense",
          href: `${b}/expenses/new`,
          icon: Plus,
        },
        {
          id: "n-purchase",
          group: "Create",
          title: "Order stock",
          href: `${b}/purchases/new`,
          icon: Plus,
        },
      ]
    : [];
  return [
    { id: "p-overview", group: "Go to", title: "Overview", href: b, icon: LayoutDashboard },
    { id: "p-customers", group: "Go to", title: "Customers", href: `${b}/customers`, icon: Users },
    { id: "p-products", group: "Go to", title: "Products", href: `${b}/products`, icon: Boxes },
    { id: "p-orders", group: "Go to", title: "Orders", href: `${b}/orders`, icon: ShoppingCart },
    { id: "p-invoices", group: "Go to", title: "Invoices", href: `${b}/invoices`, icon: FileText },
    {
      id: "p-overdue",
      group: "Go to",
      title: "Overdue invoices",
      href: `${b}/invoices?status=overdue`,
      icon: FileText,
    },
    { id: "p-staff", group: "Go to", title: "Staff", href: `${b}/staff`, icon: UserCog },
    { id: "p-settings", group: "Go to", title: "Settings", href: `${b}/settings`, icon: Settings },
    ...money.filter((i) => i.group === "Go to"),
    {
      id: "n-customer",
      group: "Create",
      title: "New customer",
      href: `${b}/customers/new`,
      icon: Plus,
    },
    {
      id: "n-product",
      group: "Create",
      title: "New product",
      href: `${b}/products/new`,
      icon: Plus,
    },
    { id: "n-order", group: "Create", title: "New order", href: `${b}/orders/new`, icon: Plus },
    ...money.filter((i) => i.group === "Create"),
  ];
}

/** ⌘K / Ctrl+K: jump to a page or find a customer, product, order or invoice. */
export function CommandMenu({ orgSlug, finance = false }: { orgSlug: string; finance?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Debounced server search; stale responses are ignored.
  useEffect(() => {
    const q = query.trim();
    if (!open || !q) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/orgs/${orgSlug}/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        if (res.ok) setHits(((await res.json()) as { data: SearchHit[] }).data);
      } catch {
        // aborted or offline: keep the last results
      }
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, open, orgSlug]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pages = staticItems(orgSlug, finance).filter(
      (i) => !q || i.title.toLowerCase().includes(q),
    );
    const found: Item[] = q
      ? hits.map((h) => ({
          id: `${h.kind}-${h.id}`,
          group: kindGroup[h.kind],
          title: h.title,
          detail: h.detail,
          href: h.href,
          icon: kindIcon[h.kind],
        }))
      : [];
    return [...found, ...pages];
  }, [query, hits, orgSlug, finance]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setHits([]);
    setActive(0);
  };
  const go = (item: Item | undefined) => {
    if (!item) return;
    close();
    router.push(item.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-muted-foreground hover:bg-accent/60 flex h-9 items-center gap-2 rounded-md border px-3 text-sm"
      >
        <Search className="size-4" aria-hidden />
        <span className="hidden sm:inline">Search…</span>
        <kbd className="bg-muted hidden rounded px-1.5 font-mono text-[11px] sm:inline">⌘K</kbd>
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Search"
        >
          <div className="absolute inset-0 bg-black/40" onClick={close} />
          <div className="bg-popover text-popover-foreground relative w-full max-w-lg overflow-hidden rounded-xl border shadow-2xl">
            <div className="flex items-center gap-2 border-b px-3">
              <Search className="text-muted-foreground size-4" aria-hidden />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                  else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((a) => Math.min(a + 1, items.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((a) => Math.max(a - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    go(items[active]);
                  }
                }}
                placeholder="Search customers, products, order or invoice numbers…"
                className="h-12 w-full bg-transparent text-sm outline-none"
                role="combobox"
                aria-label="Search"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={items[active] ? `${listId}-${items[active].id}` : undefined}
              />
            </div>
            <ul id={listId} role="listbox" className="max-h-80 overflow-y-auto p-1">
              {items.length === 0 && (
                <li className="text-muted-foreground px-3 py-6 text-center text-sm">No matches.</li>
              )}
              {items.map((item, i) => (
                <li key={item.id} role="presentation">
                  {(i === 0 || items[i - 1].group !== item.group) && (
                    <div className="text-muted-foreground px-3 pt-2 pb-1 text-xs font-medium">
                      {item.group}
                    </div>
                  )}
                  <div
                    id={`${listId}-${item.id}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onClick={() => go(item)}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm",
                      i === active && "bg-accent text-accent-foreground",
                    )}
                  >
                    <item.icon className="text-muted-foreground size-4 shrink-0" aria-hidden />
                    <span className="truncate">{item.title}</span>
                    {item.detail && (
                      <span className="text-muted-foreground ml-auto truncate text-xs">
                        {item.detail}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
