# Ledgerly

A multi-tenant business management dashboard for small trading businesses: money in (customers, orders, invoices, payments), money out (suppliers, purchase orders, bills, expenses), inventory, profit and loss, staff roles and KPIs. Built as one Next.js App Router app (Server Components, server actions and REST route handlers) on PostgreSQL.

![Ledgerly dashboard with KPI tiles, a 12-month cash chart and top customers](docs/screenshots/dashboard-light.png)

![Profit and loss: net profit per month, statement and expenses by category](docs/screenshots/profit-light.png)

| Invoices in dark mode                                            | Mobile                                               |
| ---------------------------------------------------------------- | ---------------------------------------------------- |
| ![Invoice list in dark mode](docs/screenshots/invoices-dark.png) | ![Dashboard on a phone](docs/screenshots/mobile.png) |

## Highlights

- **Multi-tenant from the start.** Every query is scoped by organization, every URL carries the org slug, and membership is checked on every page, action and API call. Tests prove one tenant can't reach another's data.
- **Money and stock that add up.** Integer cents everywhere; confirming an order locks product rows in a fixed order so two sales can't oversell the last item; every stock change is a ledger entry.
- **Real profit, not just sales.** A monthly profit and loss statement: revenue, cost of goods sold (frozen per sale at the weighted-average cost), gross margin, operating expenses by category and net profit.
- **Money out as well as in.** Purchase orders restock inventory and raise the supplier's bill; rent, wages and other costs are tracked as bills with due dates, so the dashboard shows what customers owe you next to what you owe suppliers.
- **Gap-free invoice numbers** per organization from a locked counter, with overdue and partially paid worked out at read time.
- **Roles** (owner, admin, manager, staff) enforced in one place for pages, server actions and the REST API.
- **Audit trail.** Every change is logged with a field-by-field diff.
- **Read-only demo** with a year of realistic data, one click from the landing page.
- **Polish:** dark mode, ⌘K search, mobile navigation, PDF invoices, empty, loading and error states.

## Stack

| Layer      | Choice                                               |
| ---------- | ---------------------------------------------------- |
| Framework  | Next.js 16 (App Router), React 19, TypeScript strict |
| Database   | PostgreSQL 17 (Neon in production, Docker locally)   |
| ORM        | Drizzle ORM + drizzle-kit migrations                 |
| Auth       | Better Auth with the organization plugin             |
| UI         | Tailwind CSS v4, shadcn/ui, lucide icons             |
| Validation | Zod, env vars validated with `@t3-oss/env-nextjs`    |
| Testing    | Vitest (unit, integration), Playwright (end-to-end)  |
| CI/CD      | GitHub Actions, Vercel                               |

## Getting started

```bash
pnpm install
cp .env.example .env
docker compose up -d        # or put a Neon connection string in .env
pnpm db:migrate
pnpm db:seed                # optional: demo business with a year of data
pnpm dev                    # http://localhost:3000, health check at /api/health
```

Add shadcn/ui components as needed, for example `pnpm dlx shadcn@latest add button card`.

## Demo

`pnpm db:seed` creates **Northwind Supplies** (`/demo`): four team members, 48 customers, 28 products, 11 suppliers and about a year of orders, invoices, payments, purchase orders and running costs. The business runs at a loss for its first months and turns profitable as sales grow, with a few overdue invoices and bills and some low-stock items so every panel has something to say. It is safe to re-run.

Set `DEMO_PASSWORD` and the landing page shows a **Try the demo** button that signs visitors in as the demo owner. That account is read-only: server actions and Better Auth endpoints refuse its writes, and a banner says so.

## Dashboard

The overview shows cash received this month against the same point last month, money outstanding and overdue, low stock, cash per month for the last 12 months, orders this month by status, top products and customers over 90 days, items running low and recent activity. Owners set the currency, tax rate, invoice prefix and payment terms under **Settings**.

## Roles

| Action                            | Owner | Admin | Manager | Staff |
| --------------------------------- | :---: | :---: | :-----: | :---: |
| Customers and orders              |  Yes  |  Yes  |   Yes   |  Yes  |
| Products and stock                |  Yes  |  Yes  |   Yes   |  No   |
| Invoices and payments             |  Yes  |  Yes  |   Yes   |  No   |
| Suppliers, purchases, expenses    |  Yes  |  Yes  |   Yes   |  No   |
| Profit and loss                   |  Yes  |  Yes  |   Yes   |  No   |
| Invite members, change roles      |  Yes  |  Yes  |   No    |  No   |
| Organization settings, delete org |  Yes  |  No   |   No    |  No   |

Roles live in `src/lib/permissions.ts`. Every org-scoped page goes through `requireMembership()` and every mutation through `orgAction()` (`src/lib/safe-action.ts`), which check sign-in, membership of the org in the URL, role and input before running.

GitHub sign-in turns on when `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are set. Callback URL: `<BETTER_AUTH_URL>/api/auth/callback/github`.

## How money goes out

1. **Purchase order**: pick a supplier and the products you're restocking, with what each unit costs you.
2. **Receive**: stock goes up (a `purchase` entry in the ledger), each product's cost moves to the weighted average of old and new stock, and the supplier's bill is raised, due in 30 days.
3. **Expenses**: rent, wages, utilities, software, marketing and the rest are recorded as bills, already paid or due later. Pay them when they're settled; void ones entered by mistake.
4. **Profit and loss** (accrual basis): revenue is invoiced sales before tax; cost of goods sold is what those items cost when they left stock; operating expenses are non-stock bills by date. Buying stock isn't an expense until it sells, so a big restock doesn't show up as a loss.

## How a sale flows

1. **Draft order**: pick a customer and products. Prices are copied onto the order lines, so editing a product later doesn't change past orders.
2. **Confirm**: product rows are locked in a fixed order, stock is checked for every line, then deducted with `sale` entries in the stock ledger. Any shortage aborts the whole order.
3. **Invoice**: one live invoice per order, numbered per organization (`INV-0001`…) from a locked counter, due after the org's payment terms.
4. **Payments**: partial payments are allowed and overpayment is refused. The invoice becomes paid when the balance hits zero. "Overdue" and "partially paid" are worked out when read, so no cron job is needed.
5. **Cancel / void**: voiding needs an invoice with no payments; cancelling a confirmed order returns its stock with `cancellation` ledger entries.

## Scripts

| Script                            | What it does                    |
| --------------------------------- | ------------------------------- |
| `pnpm dev` / `build` / `start`    | Next.js                         |
| `pnpm lint` / `typecheck`         | ESLint, `tsc --noEmit`          |
| `pnpm format` / `format:check`    | Prettier                        |
| `pnpm test`                       | Vitest                          |
| `pnpm db:generate` / `db:migrate` | Create and apply SQL migrations |
| `pnpm db:studio`                  | Browse the database             |
| `pnpm db:seed`                    | Load the demo business          |

## Architecture

```
Browser ──► Next.js App Router (one deployment)
              ├─ Server Components  ── read via features/*/queries.ts ──┐
              ├─ Server actions     ── orgAction(): session → membership │
              │                        → demo guard → role → Zod        ├─► Drizzle ─► PostgreSQL
              ├─ /api/v1 handlers   ── same actions and queries ────────┤
              └─ /api/auth/*        ── Better Auth (sessions, orgs) ────┘
```

- **One code path per rule.** The REST API calls the same server actions as the forms, so role checks, validation, locking and the activity log can't drift apart.
- **Lists are URL state.** Search, filters, sort and page live in the query string and are rendered on the server, so every view is linkable and the back button works.
- **Feature folders.** Each module (`src/features/orders`, …) owns its queries, actions, schemas and components; `src/app` holds routes only.
- **Errors are values.** Actions return `{ ok, data }` or `{ ok: false, code, error, fieldErrors }`; the API maps `code` to an HTTP status.

## REST API

JSON under `/api/v1/orgs/:orgSlug` for customers, products (plus stock adjustments), orders (confirm, fulfil, cancel), invoices (payments, void) and search. Responses are `{ data, meta? }` or `{ error: { code, message, fields? } }`. The full reference is at **`/docs/api`** in the running app.

## Project structure

```
src/
  app/           routes only (pages, layouts, route handlers)
  features/      one folder per module: queries, actions, schemas, components
  db/            Drizzle client and schema
  lib/           shared helpers (money, auth, permissions)
  components/ui  shadcn components
drizzle/         committed SQL migrations
tests/           unit, integration, e2e
```

## Roadmap

- [x] Phase 0: Foundation (tooling, database, CI)
- [x] Phase 1: Auth, organizations and roles
- [x] Phase 2: Customers and products
- [x] Phase 3: Orders, invoices and payments
- [x] Phase 4: Dashboard KPIs, settings and demo
- [x] Phase 5: REST API and docs, dark mode, ⌘K search, mobile nav, error pages
- [x] Phase 6: Suppliers, purchase orders, expenses and profit and loss

## Deploying

1. Create a Neon database and copy its connection string.
2. Import the repo into Vercel and set `DATABASE_URL`, `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `BETTER_AUTH_URL` (your site URL) and, for the demo, `DEMO_PASSWORD`.
3. From your machine, with `DATABASE_URL` pointing at Neon: `pnpm db:migrate && pnpm db:seed`.
