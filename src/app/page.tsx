import { Boxes, FileText, PiggyBank, Receipt } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { DemoButton } from "@/features/demo/demo-button";
import { demoEnabled } from "@/lib/demo";

const modules = [
  { icon: FileText, title: "Sales", body: "Customers, orders, invoices and payments." },
  { icon: Boxes, title: "Inventory", body: "Stock, purchase orders and suppliers." },
  { icon: Receipt, title: "Expenses", body: "Bills, running costs and what you owe." },
  { icon: PiggyBank, title: "Profit", body: "Monthly profit and loss, margins and KPIs." },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-12 px-6 py-24">
      <div className="space-y-4">
        <p className="text-muted-foreground text-sm font-medium tracking-wide uppercase">
          Ledgerly
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Run your small business from one dashboard.
        </h1>
        <p className="text-muted-foreground max-w-2xl text-lg">
          Sales, stock, expenses and profit for a small business, built with Next.js and PostgreSQL.
        </p>
        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <Link href="/sign-up" className={buttonVariants({ size: "lg" })}>
            Get started
          </Link>
          <Link href="/sign-in" className={buttonVariants({ size: "lg", variant: "outline" })}>
            Sign in
          </Link>
          {demoEnabled() && <DemoButton />}
        </div>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {modules.map(({ icon: Icon, title, body }) => (
          <li key={title} className="bg-card rounded-xl border p-5 shadow-xs">
            <Icon className="text-muted-foreground mb-3 size-5" aria-hidden />
            <h2 className="font-medium">{title}</h2>
            <p className="text-muted-foreground mt-1 text-sm">{body}</p>
          </li>
        ))}
      </ul>
      <footer className="text-muted-foreground flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <Link href="/docs/api" className="hover:text-foreground underline-offset-4 hover:underline">
          API reference
        </Link>
        <a
          href="https://github.com/Psalmseen/ledgerly"
          className="hover:text-foreground underline-offset-4 hover:underline"
        >
          Source on GitHub
        </a>
      </footer>
    </main>
  );
}
