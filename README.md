# Stockwise

Inventory management for growing stores: products and stock levels, customer orders, supplier
purchase orders, stock adjustments with review, analytics, reports and team access.

| | |
| --- | --- |
| **Web** | React 19, Vite, Tailwind CSS 4, shadcn/ui, TanStack Query, React Router, Recharts — `apps/web` |
| **API** | NestJS 12, Prisma 7, PostgreSQL, JWT + rotating refresh cookie, Swagger — `apps/api` |
| **Plan** | [plan.md](plan.md): scope, assumptions, architecture, database design, delivery phases |
| **Deployment** | [docs/deployment.md](docs/deployment.md): Clouzark (web, API, PostgreSQL) |

## Run it locally

Requirements: Node.js 24.11 or newer, pnpm 12 (`corepack enable`). Docker is not needed.

```bash
pnpm install

# 1. API configuration
cp apps/api/.env.example apps/api/.env
#    then edit apps/api/.env:
#    - JWT_ACCESS_SECRET: node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
#    - SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD: your first admin (12+ characters)
#    - SEED_DEMO_DATA=true for sixty days of fictional sample activity

# 2. Database: a real PostgreSQL in .data/postgres, migrated and seeded (keep it running)
pnpm dev:db --setup

# 3. In a second terminal: API on :4000 and web app on :5173
pnpm dev
```

Open http://localhost:5173 and sign in with the seed admin. API docs: http://localhost:4000/api/docs.

The web app calls the API through its own `/api` path (Vite proxy here, `apps/web/server.mjs` in
production), so the session cookie is always first-party.

## Everyday commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | API (watch mode) and web app together |
| `pnpm dev:db` | Start the local database again (add `--setup` to migrate and seed) |
| `pnpm db:migrate` | Create a migration after changing `apps/api/prisma/schema.prisma` |
| `pnpm db:deploy` / `pnpm db:seed` | Apply migrations / seed |
| `pnpm typecheck` · `pnpm lint` · `pnpm build` | Checks and production builds |
| `pnpm test` | All tests: API unit + integration (throwaway PostgreSQL), web unit |

## Roles

| | Admin | Manager | Staff |
| --- | :-: | :-: | :-: |
| See everything, create orders, manage customers | ✓ | ✓ | ✓ |
| Record stock adjustments | ✓ | ✓ | ✓ (a manager reviews) |
| Products, categories, suppliers, purchase orders, cancel orders, review adjustments, export | ✓ | ✓ | — |
| Workspace settings and team | ✓ | — | — |

The API enforces every rule; the web app only hides what a role cannot do.

## How stock stays correct

- Only `StockService` (`apps/api/src/modules/inventory/stock.service.ts`) changes a product's
  on-hand quantity. It locks the product rows, refuses to go below zero, writes a ledger entry
  with the resulting balance and average cost, and raises low-stock alerts — in the same
  database transaction as the order, receipt or adjustment that caused it.
- The database refuses negative stock and invalid quantities with CHECK constraints as well.
- Orders claim stock when created (on hand minus other open orders) and deduct it at
  fulfilment; receipts update the moving average cost; analytics rebuild past inventory value
  from the ledger.

## Project layout

```
apps/api     NestJS API — src/modules/<feature>, prisma/ (schema, migrations, seed), test/
apps/web     React app — src/features/<feature>, src/components/{ui,common,layout}, src/lib
scripts      Local and test PostgreSQL without Docker
docker       API Dockerfile (runtime + migrate targets) and an optional compose file
docs         Deployment guide
```
