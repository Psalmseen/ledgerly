# Ledgerly

A multi-tenant business management dashboard: customers, inventory, orders, invoices, payments, staff roles and KPIs. Built as one Next.js App Router app (Server Components, server actions and REST route handlers) on PostgreSQL.

> Status: **Phase 2, customers and products.** See the roadmap below.

## Stack

| Layer      | Choice                                                       |
| ---------- | ------------------------------------------------------------ |
| Framework  | Next.js 16 (App Router), React 19, TypeScript strict         |
| Database   | PostgreSQL 17 (Neon in production, Docker locally)           |
| ORM        | Drizzle ORM + drizzle-kit migrations                         |
| Auth       | Better Auth with the organization plugin (Phase 1)           |
| UI         | Tailwind CSS v4, shadcn/ui, lucide icons                     |
| Validation | Zod, env vars validated with `@t3-oss/env-nextjs`            |
| Testing    | Vitest (unit, integration), Playwright (end-to-end, Phase 2) |
| CI/CD      | GitHub Actions, Vercel                                       |

## Getting started

```bash
pnpm install
cp .env.example .env
docker compose up -d        # or put a Neon connection string in .env
pnpm db:migrate
pnpm dev                    # http://localhost:3000, health check at /api/health
```

Add shadcn/ui components as needed, for example `pnpm dlx shadcn@latest add button card`.

## Roles

| Action                            | Owner | Admin | Manager | Staff |
| --------------------------------- | :---: | :---: | :-----: | :---: |
| Customers and orders              |  Yes  |  Yes  |   Yes   |  Yes  |
| Products and stock                |  Yes  |  Yes  |   Yes   |  No   |
| Invoices and payments             |  Yes  |  Yes  |   Yes   |  No   |
| Invite members, change roles      |  Yes  |  Yes  |   No    |  No   |
| Organization settings, delete org |  Yes  |  No   |   No    |  No   |

Roles live in `src/lib/permissions.ts`. Every org-scoped page goes through `requireMembership()` and every mutation through `orgAction()` (`src/lib/safe-action.ts`), which check sign-in, membership of the org in the URL, role and input before running.

GitHub sign-in turns on when `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are set. Callback URL: `<BETTER_AUTH_URL>/api/auth/callback/github`.

## Scripts

| Script                            | What it does                    |
| --------------------------------- | ------------------------------- |
| `pnpm dev` / `build` / `start`    | Next.js                         |
| `pnpm lint` / `typecheck`         | ESLint, `tsc --noEmit`          |
| `pnpm format` / `format:check`    | Prettier                        |
| `pnpm test`                       | Vitest                          |
| `pnpm db:generate` / `db:migrate` | Create and apply SQL migrations |
| `pnpm db:studio`                  | Browse the database             |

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

- [ ] Phase 0: Foundation (tooling, database, CI). Code done, Vercel deploy pending
- [x] Phase 1: Auth, organizations and roles
- [x] Phase 2: Customers and products
- [ ] Phase 3: Orders, invoices and payments
- [ ] Phase 4: Dashboard KPIs and staff
- [ ] Phase 5: Polish, API docs and demo
