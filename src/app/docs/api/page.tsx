import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "API reference · Ledgerly" };

type Endpoint = { method: "GET" | "POST" | "PATCH"; path: string; does: string; body?: string };

const groups: { name: string; permission: string; endpoints: Endpoint[] }[] = [
  {
    name: "Customers",
    permission: "Any member can read and write.",
    endpoints: [
      {
        method: "GET",
        path: "/customers",
        does: "List. Query: q, page, sort (name, email, createdAt), status (active, archived, all).",
      },
      {
        method: "POST",
        path: "/customers",
        does: "Create.",
        body: `{ "name": "Ada Lovelace", "email": "ada@example.com", "city": "London" }`,
      },
      { method: "GET", path: "/customers/:id", does: "One customer." },
      {
        method: "PATCH",
        path: "/customers/:id",
        does: "Change some fields; the rest stay as they are.",
        body: `{ "phone": "+44 20 7946 0000" }`,
      },
    ],
  },
  {
    name: "Products",
    permission: "Everyone reads; owners, admins and managers write.",
    endpoints: [
      {
        method: "GET",
        path: "/products",
        does: "List. Query: q, page, sort (name, sku, price, stock, createdAt), status.",
      },
      {
        method: "POST",
        path: "/products",
        does: 'Create with opening stock. Money is "12.50" or 12.5.',
        body: `{ "name": "Kettle", "sku": "KET-1", "price": "39.00", "cost": "22.00", "lowStockThreshold": 5, "openingStock": 20 }`,
      },
      { method: "GET", path: "/products/:id", does: "One product." },
      {
        method: "PATCH",
        path: "/products/:id",
        does: "Change name, sku, description, price, cost or lowStockThreshold.",
        body: `{ "price": "42.00" }`,
      },
      {
        method: "POST",
        path: "/products/:id/stock",
        does: "Adjust stock; every change lands in the stock ledger.",
        body: `{ "qtyDelta": -2, "reason": "damage", "note": "Dropped" }`,
      },
    ],
  },
  {
    name: "Orders",
    permission: "Any member.",
    endpoints: [
      {
        method: "GET",
        path: "/orders",
        does: "List. Query: q, page, sort (number, createdAt, total), status (draft, confirmed, fulfilled, cancelled).",
      },
      {
        method: "POST",
        path: "/orders",
        does: "Create a draft. Prices are copied from the products.",
        body: `{ "customerId": "…", "lines": [{ "productId": "…", "quantity": 2 }] }`,
      },
      { method: "GET", path: "/orders/:id", does: "One order with its lines." },
      {
        method: "POST",
        path: "/orders/:id/confirm",
        does: "Reserve stock. Fails with 409 if any line is short.",
      },
      { method: "POST", path: "/orders/:id/fulfil", does: "Mark a confirmed order as delivered." },
      {
        method: "POST",
        path: "/orders/:id/cancel",
        does: "Cancel, returning stock if it was confirmed.",
      },
    ],
  },
  {
    name: "Invoices",
    permission: "Everyone reads; owners, admins and managers write.",
    endpoints: [
      {
        method: "GET",
        path: "/invoices",
        does: "List. Query: q, page, sort (number, issuedAt, dueAt, total), status (open, overdue, paid, void).",
      },
      {
        method: "POST",
        path: "/invoices",
        does: "Invoice a confirmed order.",
        body: `{ "orderId": "…" }`,
      },
      { method: "GET", path: "/invoices/:id", does: "One invoice with lines and payments." },
      {
        method: "POST",
        path: "/invoices/:id/payments",
        does: "Record a payment. Partial payments are fine; overpaying is refused.",
        body: `{ "amount": "50.00", "method": "bank_transfer", "paidOn": "2026-12-01", "reference": "TX-1" }`,
      },
      { method: "POST", path: "/invoices/:id/void", does: "Void an invoice with no payments." },
    ],
  },
];

const errors = [
  ["401", "unauthorized", "No session."],
  ["403", "forbidden", "Your role can't do this, or you're in the read-only demo."],
  ["404", "not_found", "No such organization (or you're not in it), or no such record."],
  ["409", "conflict", "A business rule said no: not enough stock, duplicate SKU, overpayment."],
  ["422", "validation_failed", "The body didn't validate. fields says which and why."],
];

const methodTone = {
  GET: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  POST: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  PATCH: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
};

function Code({ children }: { children: string }) {
  return (
    <pre className="bg-muted overflow-x-auto rounded-md px-3 py-2 font-mono text-xs leading-relaxed">
      {children}
    </pre>
  );
}

export default function ApiDocs() {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-12 px-6 py-16">
      <header className="space-y-3">
        <Link href="/" className="text-muted-foreground text-sm hover:underline">
          Ledgerly
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">API reference</h1>
        <p className="text-muted-foreground max-w-2xl">
          A JSON API over the same rules as the app: every call goes through the same role checks,
          validation, stock locking and activity log as the buttons do.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Basics</h2>
        <ul className="text-muted-foreground list-disc space-y-2 pl-5 text-sm">
          <li>
            Base URL: <code className="text-foreground">/api/v1/orgs/:orgSlug</code>, where{" "}
            <code className="text-foreground">orgSlug</code> is the address of your business, as in{" "}
            <code className="text-foreground">/acme/customers</code>.
          </li>
          <li>
            Auth: the session cookie you get by signing in. Calls from the app&apos;s own origin
            work as-is.
          </li>
          <li>
            Success: <code className="text-foreground">{`{ "data": … }`}</code>, and lists add{" "}
            <code className="text-foreground">{`"meta": { page, pageSize, total, pageCount }`}</code>
            .
          </li>
          <li>Money comes back as integer cents (priceCents, totalCents) to avoid rounding.</li>
        </ul>
        <Code>{`curl -b cookies.txt https://your-app.example/api/v1/orgs/acme/invoices?status=overdue

{ "data": [{ "id": "…", "number": 42, "totalCents": 21500, … }],
  "meta": { "page": 1, "pageSize": 20, "total": 3, "pageCount": 1 } }`}</Code>
      </section>

      {groups.map((g) => (
        <section key={g.name} className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold">{g.name}</h2>
            <p className="text-muted-foreground text-sm">{g.permission}</p>
          </div>
          <ul className="divide-y rounded-xl border">
            {g.endpoints.map((e) => (
              <li key={e.method + e.path} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-xs font-semibold ${methodTone[e.method]}`}
                  >
                    {e.method}
                  </span>
                  <code className="font-mono text-sm">{e.path}</code>
                </div>
                <p className="text-muted-foreground text-sm">{e.does}</p>
                {e.body && <Code>{e.body}</Code>}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Invoice PDF</h2>
          <p className="text-muted-foreground text-sm">
            <code>GET /api/v1/invoices/:id/pdf</code> returns the invoice as a PDF for members of
            its business.
          </p>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Errors</h2>
        <Code>{`{ "error": { "code": "validation_failed", "message": "Please fix the highlighted fields.",
             "fields": { "email": ["Enter a valid email"] } } }`}</Code>
        <table className="w-full text-sm">
          <thead className="text-muted-foreground text-left">
            <tr>
              <th className="py-2 pr-4 font-medium">Status</th>
              <th className="py-2 pr-4 font-medium">code</th>
              <th className="py-2 font-medium">When</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {errors.map(([status, code, when]) => (
              <tr key={code}>
                <td className="py-2 pr-4 font-mono">{status}</td>
                <td className="py-2 pr-4 font-mono">{code}</td>
                <td className="text-muted-foreground py-2">{when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
