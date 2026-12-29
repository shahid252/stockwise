# Stockwise — Product & Engineering Plan

Inventory management SaaS. NestJS API, React web app, PostgreSQL.

| | |
| --- | --- |
| **Status** | Phases 1–4 complete; phase 5 mostly complete — open items in [section 9](#9-delivery-phases). |
| **Design reference** | `Stockwise dashboard, emerald and amber.pdf` (11 desktop screens), `Stockwise mobile prototype - all screens.pdf` (11 mobile screens) |
| **Functional source** | Derived from the prototype — see the note below |
| **Last updated** | 18 December 2026 |

> **Feature list not found.** The brief mentions an attached feature list, but the project folder
> contains only the two prototype PDFs. The functional scope in [section 3](#3-functional-scope) is
> therefore derived from every screen, column, button and label in the prototype, and each business
> rule the prototype does not spell out is recorded as a numbered assumption in
> [section 4](#4-assumptions-and-business-rules). If a feature list exists, check it against
> section 3 — anything missing there is a gap to add.

---

## 1. What we are building

A workspace where a growing store knows what it has, what is moving, and what needs attention:
products and stock levels, customer orders, supplier purchase orders, stock adjustments with a
traceable reason for every change, analytics, exportable reports, and team access.

**Quality bar.** A premium SaaS product, not a generic admin template: considered typography, a
restrained emerald-and-amber palette, tables that sort, filter, search and paginate, charts that
read at a glance, and every screen usable on a phone without horizontal scrolling. No button
exists that does nothing.

---

## 2. Prototype analysis

### 2.1 Screens

| # | Screen | Desktop | Mobile | Key content |
| --- | --- | --- | --- | --- |
| 1 | Overview | ✓ | ✓ | 5 stat cards, inventory value trend, stock by category, restock watchlist, recent activity |
| 2 | Inventory | ✓ | ✓ | 4 stat cards, product catalog (SKU, category, stock bar, price, supplier, status), Add product, status filter chips (mobile) |
| 3 | Orders | ✓ | ✓ | 4 stat cards, order table (number, customer, date, items, total, status), status filter chips (mobile) |
| 4 | Purchase orders | ✓ | ✓ | 4 stat cards, PO table (number, supplier, created, products, expected, status), Create PO |
| 5 | Suppliers | ✓ | ✓ | 4 stat cards, directory (contact, products, last delivery, open POs, status) |
| 6 | Customers | ✓ | ✓ | 4 stat cards, activity table (email, orders, total spent, last order, New/Returning) |
| 7 | Stock adjustments | ✓ | ✓ | 4 stat cards incl. "Awaiting review", adjustment log (reference, product, reason, changed by, date, ± quantity) |
| 8 | Analytics | ✓ | ✓ | Value, units on hand, turnover, sell-through, value trend, category mix, received-vs-shipped bars |
| 9 | Reports | ✓ | ✓ | Reports library with per-report download (PDF/CSV) |
| 10 | Settings | ✓ | ✓ | Store profile, low-stock alerts toggle, default reorder threshold, team access, data export |
| 11 | More | — | ✓ | Mobile hub linking the modules that do not fit the bottom tab bar |

Shell: left sidebar (desktop), bottom tab bar with *Overview · Inventory · Orders · Analytics · More*
(mobile), breadcrumb, global search ("Search products, orders"), date-range control, user avatar.

### 2.2 Design language

- **Palette.** Emerald `#0F7A56` (primary, active navigation, lead stat card), deep forest
  `#0B3B2E` (headings, trend-chart card), amber `#F5A524` (accent: chart line, active marker,
  avatar), sage `#F1F5F2` (sidebar, quiet stat cards, table header), hairline borders `#DBE5DF`.
- **Type.** Sora for headings and numerals; Manrope for body and UI text (the same pairing as raviya.app). Uppercase,
  letter-spaced micro-labels for stat captions and table headers.
- **Status language.** Soft-tinted pills: green *In stock / Fulfilled / Confirmed / Active*, amber
  *Low stock / Pending*, rose *Out of stock*, blue *Processing / In transit / New*, grey *Draft*.
- **Pattern.** Every module page is *title → one-line description → stat row (first card emerald)
  → one primary card holding the table*. Mobile turns each table row into a stacked card.

### 2.3 Where the build improves on the prototype

| Prototype | Build | Why |
| --- | --- | --- |
| Tables are static | Sortable columns, search, filters, pagination, row actions | Required by the brief; the prototype shows only 5–6 rows |
| Bullet dots in the sidebar | Lucide icons, grouped sections, amber active marker kept | Faster scanning; matches the icon language of the mobile tab bar |
| Card radius ≈ 20 px | 12 px cards, 8 px controls | Brief asks to avoid excessive rounding |
| "Stockwise Plus" upsell card | **Restock signals** card: live count of products at or below reorder level, linking to the filtered catalog | No billing or plans are in scope; an upsell with no destination would be a dead element |
| Date range shown on every page | Shown only where it filters data (Overview, Orders, Purchase orders, Stock adjustments, Analytics, Reports) | A control that changes nothing is noise |
| Report format fixed per report | Each report downloads as CSV or PDF | Small cost, clearly more useful |
| No notifications | Bell with unread count; low-stock, out-of-stock and adjustment-review notifications | Required by the brief; realises the "Low-stock alerts" setting |
| No detail screens | Detail pages for product, order, purchase order, supplier, customer | Needed to complete real workflows (fulfil, receive, review history) |
| No category management | *Categories* tab inside Inventory | Products need categories; a tab avoids a new top-level module |
| No sign-in | Login, session refresh, role-based access | Required by the brief |
| "SAMPLE DATA" footer | Removed | The app runs on real data |
| Stock by category as a donut in four greens | Ranked horizontal bars in one hue, with value and share on each row | Bars compare more precisely than donut segments, and four shades of one green cannot tell nominal categories apart; the names carry identity |
| Received vs shipped in emerald and forest | Emerald and amber, both checked for colour-vision separation, plus a legend and a table view | The prototype pair is too close in lightness to separate reliably |
| Charts only | Every chart can switch to a data table | Exact values and screen-reader access |

---

## 3. Functional scope

### 3.1 Navigation

Visitors who are not signed in see a public landing page at `/` (welcome, features, how it works, about us, start-free form, footer). Signed-in members who open `/` go straight to the dashboard, whose Overview lives at `/dashboard`; every other page keeps its URL.

```
WORKSPACE   Overview · Inventory · Orders · Purchase orders · Suppliers · Customers · Stock adjustments
INSIGHTS    Analytics · Reports
ADMIN       Settings  (Workspace · Team · Account)
```

Mapping from the brief's generic list: *Dashboard* → Overview · *Inventory / Products / Categories*
→ Inventory (Products and Categories tabs) · *Stock Management* → Stock adjustments · *Purchases* →
Purchase orders · *Sales* → Orders and Customers · *Reports and Analytics* → Analytics, Reports ·
*User Management* → Settings › Team. No module is added beyond what the prototype shows.

### 3.2 Features by module

| Module | Features |
| --- | --- |
| **Auth** | Sign in, sign out, silent session refresh, protected routes, change password, edit own profile · **forgot password** by emailed one-time link · optional sign-up as Staff (`ALLOW_SIGNUP`) |
| **Overview** | Inventory value with change over the period · product count · low-stock count · orders today vs yesterday · open purchase orders and how many are due soon · value trend · stock by category · restock watchlist with one-click *Reorder* (opens a purchase order pre-filled with the product and its supplier) · recent stock activity |
| **Inventory › Products** | List with search, category / supplier / stock-status filters, sorting, pagination · create, edit, archive, delete · stock level bar and status · product detail with movement history · adjust stock and reorder from the detail page |
| **Inventory › Categories** | List with product counts · create, rename, delete (blocked while products use it) |
| **Orders** | List with search, status filter, date range · create order with line items and live totals · status flow *Pending → Processing → Fulfilled*, cancel · fulfilment deducts stock · order detail |
| **Purchase orders** | List with search, status filter, date range · create and edit drafts with line items · flow *Draft → Confirmed → In transit → Received*, cancel · receiving records received quantities and adds stock · detail page |
| **Suppliers** | Directory with search and status filter · create, edit, deactivate, delete (blocked while referenced) · product count, last delivery, open POs · detail with products and purchase orders |
| **Customers** | List with search and New / Returning filter · create, edit, delete (blocked while orders exist) · order count, total spent, last order · detail with order history |
| **Stock adjustments** | Log with search, reason and status filters, date range · record an adjustment (product, reason, ± quantity, note) · review queue with approve / reject |
| **Analytics** | Inventory value, units on hand, turnover rate, sell-through · value trend · category mix · units received vs shipped per day |
| **Reports** | Eight reports, each as CSV or PDF: inventory valuation, low-stock summary, sales by product, supplier delivery log, stock movement ledger, purchase order summary, customer summary, stock adjustment log |
| **Settings › Workspace** | Store profile (name, logo, contact details, currency) · low-stock alerts on/off · default reorder threshold · data export (products, suppliers, customers, orders, purchase orders as CSV) |
| **Settings › Team** | List members · add member · change role · deactivate / reactivate · reset password |
| **Notifications** | Unread badge · list · mark one / all as read · deep link to the product or adjustment |
| **Global search** | `Ctrl/⌘ K` palette across products, orders, purchase orders, suppliers and customers |

---

## 4. Assumptions and business rules

These fill gaps the prototype leaves open. Each is implemented as written and is cheap to change —
please confirm or correct them.

**Stock and costing**

1. **One stock location.** The prototype shows a single on-hand figure per product; there are no
   warehouses or bins.
2. **Stock changes only through the ledger.** Every change to a product's on-hand quantity is
   written as a stock movement in the same database transaction, with the resulting balance. Stock
   can never go below zero (enforced in code and by a database constraint).
3. **Orders deduct stock at fulfilment**, matching "Order fulfilled −8 units" in the prototype's
   activity feed. To prevent overselling, an order can only be *created* for quantities that are
   available — on hand minus what other open orders have already claimed.
4. **Fulfilled orders cannot be cancelled.** A return is recorded as a stock adjustment with the
   reason *Customer return*.
5. **Purchase orders are received in one step.** The receiver confirms the quantity that arrived
   per line (defaults to the ordered quantity; a short delivery is recorded as such). Split
   deliveries across several dates are out of scope.
6. **Moving average cost.** Receiving a purchase order updates the product's cost to the weighted
   average of existing stock and the received units. Inventory value is always *on hand × cost*.
7. **Historical inventory value is reconstructed from the ledger** (each movement stores the unit
   cost at that moment), so no nightly snapshot job is needed. A manual edit of a product's cost
   re-values current stock without a ledger entry, so earlier points on the trend line are
   approximate after such an edit.

**Stock status and alerts**

8. **Out of stock** = 0 on hand. **Low stock** = on hand at or below the product's reorder level.
   A product without its own reorder level uses the workspace *default reorder threshold*.
9. **Low-stock alerts** are in-app notifications sent to all active team members when a product
   crosses into low stock or out of stock, when the setting is on. Email alerts are out of scope
   (no mail provider is specified).

**Adjustments and approval**

10. **Review rule.** "Awaiting review / Needs approval" is implemented by role: adjustments
    recorded by *Staff* wait for a Manager or Admin to approve them and change stock only on
    approval; adjustments recorded by Managers and Admins apply immediately.

**People and access**

11. **Three roles.**

    | Capability | Admin | Manager | Staff |
    | --- | :-: | :-: | :-: |
    | View all modules, analytics | ✓ | ✓ | ✓ |
    | Create and progress orders; manage customers | ✓ | ✓ | ✓ |
    | Record stock adjustments | ✓ | ✓ | ✓ (needs review) |
    | Cancel orders; approve / reject adjustments | ✓ | ✓ | — |
    | Manage products, categories, suppliers, purchase orders | ✓ | ✓ | — |
    | Download reports and data exports | ✓ | ✓ | — |
    | Workspace settings, team management | ✓ | — | — |

12. **Team members are created by an Admin with an initial password** that the member changes
    after signing in. There is no invitation email. *Amended:* **Forgot password** works by email: the sign-in page sends a one-time link (valid 60 minutes, newest link only, stored hashed) that lets the member choose a new password and signs them out everywhere. It needs `SMTP_URL`; without it no email is sent and an Admin can still reset the password in Settings › Team. A deployment can also turn on open
    **sign-up** (`ALLOW_SIGNUP=true`, off by default): the sign-in page then links to a sign-up page
    that creates a **Staff** account and signs it in. It can never create a Manager or Admin; an
    Admin changes the role in Settings › Team.
13. **One workspace per deployment.** The prototype shows a single store; multi-tenancy is out of
    scope.
14. **Customers are records, not users.** They do not sign in. *New* = at most one order;
    *Returning* = two or more.

**Presentation**

15. **Currency** is one workspace-wide setting (default USD). Amounts are stored as exact decimals.
16. **Days are the viewer's days.** "Today", date ranges and per-day chart buckets use the
    browser's time zone, sent with each request.
17. **Metric definitions.** *Turnover rate* = cost of goods sold in the period, annualised,
    divided by average inventory value in the period. *Sell-through* = units sold ÷ (units sold +
    units on hand at period end).
18. **Store logo** is a PNG, JPEG or WebP up to 200 KB, stored with the settings record, so no
    file-storage service is needed.

*Added during development*

19. **Open purchase order** = draft, confirmed or in transit. **Awaiting delivery / on order** =
    confirmed or in transit (drafts are plans, not commitments).
20. **Order flow is strict:** an order must be *processing* before it can be fulfilled; only
    managers and admins can cancel.
21. **Adjustment reasons follow the direction:** *Stock received* and *Customer return* only add;
    *Damaged goods* and *Theft or loss* only remove; *Count correction* and *Other* go either way.
22. **Turnover rating:** 4× a year or more is *Healthy*, 2–4× *Moderate*, below 2× *Slow moving*.
23. **Sales this month** (Reports) counts fulfilled orders, compared with the same number of days
    of the previous month.
24. **Inventory value includes archived products** that still hold stock, because the stock is
    still on the shelf.

---

## 5. Architecture

### 5.1 Repository layout

A pnpm workspace with two applications. Tooling mirrors the sibling project `raviya`, whose setup
is already proven on the same hosting (Clouzark).

```
stockwise/
├─ apps/
│  ├─ api/                    NestJS REST API
│  │  ├─ prisma/              schema.prisma, migrations/, seed.ts
│  │  ├─ src/
│  │  │  ├─ common/           exception filter, response envelope, pagination, guards, decorators
│  │  │  ├─ config/           validated environment
│  │  │  ├─ database/         PrismaService
│  │  │  └─ modules/          auth, users, settings, categories, suppliers, products, inventory,
│  │  │                       customers, sales-orders, purchase-orders, stock-adjustments,
│  │  │                       analytics, reports, notifications, search, health
│  │  └─ test/                integration tests (real PostgreSQL)
│  └─ web/                    React + Vite single-page app
│     └─ src/
│        ├─ components/       ui/ (shadcn), layout/, common/
│        ├─ features/         auth, dashboard, inventory, orders, purchase-orders, suppliers,
│        │                    customers, stock-adjustments, analytics, reports, settings,
│        │                    notifications, search
│        ├─ hooks/ lib/ routes/ types/ utils/
├─ docker/                    Dockerfile.api, docker-compose.yml
├─ scripts/                   dev-db (PostgreSQL without Docker), test-db
├─ docs/                      architecture, API, deployment
└─ plan.md
```

### 5.2 Technology

| Layer | Choice | Version | Note |
| --- | --- | --- | --- |
| Runtime | Node.js | 24 LTS (≥ 24.11) | |
| Package manager | pnpm workspaces | 12 | |
| Language | TypeScript | 6.0 | 7.x is the newest release line; 6.0 is what the NestJS CLI and ts-jest are proven against |
| API framework | NestJS | 12 | |
| ORM | Prisma + `@prisma/adapter-pg` | 7.10 | The `latest` npm tag is an 8.0 release candidate; 7.10 is the stable line |
| Database | PostgreSQL | 16+ | |
| Validation | class-validator, class-transformer | 0.15 / 0.5 | |
| Auth | `@nestjs/jwt`, Argon2id (`@node-rs/argon2`) | | |
| API docs | `@nestjs/swagger` | 12 | Served at `/api/docs` |
| Web | React + Vite | 19 / 8 | |
| Styling | Tailwind CSS + shadcn/ui on Radix | 4 | |
| Routing | React Router | 8 | |
| Server state | TanStack Query | 5 | |
| Forms | React Hook Form + Zod | 7 / 4 | |
| Charts / icons | Recharts, Lucide | 3 / 1 | |
| Tests | Jest + Supertest (API), Vitest (web) | 30 / 5 | |

### 5.3 Request flow

```mermaid
flowchart LR
  B[Browser · React SPA] -- "/api/v1 · Bearer access token" --> G[Guards: JWT → Roles]
  G --> C[Controller · DTO validation]
  C --> S[Service · business rules]
  S -- "transaction" --> P[(PostgreSQL via Prisma)]
  S --> L[StockService · ledger + balance + alerts]
  L --> P
  C -- "{ data, meta }" --> B
```

- **Envelope.** Success: `{ "data": …, "meta": { page, pageSize, total, totalPages } }`.
  Error: `{ "error": { code, message, details?, requestId } }`. One global exception filter maps
  validation errors, domain errors and database constraint violations to this shape.
- **Lists.** `?page&pageSize&sort&order&search` plus module filters; `pageSize` capped at 100.
- **Single writer for stock.** Only `StockService` changes `quantity_on_hand`. It locks the product
  row, validates the resulting balance, writes the movement, updates the average cost on receipts,
  and raises low-stock notifications — all inside the caller's transaction.

### 5.4 Authentication

- **Access token**: JWT, 15 minutes, held in memory by the web app and sent as `Authorization: Bearer`.
- **Refresh token**: opaque random value, 7 days, in an `HttpOnly` cookie scoped to the auth
  routes; only its SHA-256 hash is stored. Every refresh rotates it. Presenting an already-used
  token revokes the whole token family (theft detection).
- **Passwords**: Argon2id. Sign-in is rate limited. Changing a password signs out other sessions.
- **Authorisation**: a global JWT guard (opt-out with `@Public()`) and a roles guard (`@Roles()`).
  The web app hides what a role cannot do; the API enforces it.
- **Cross-site note.** The web app calls the API through a same-origin `/api` path (Vite proxy in
  development, `apps/web/server.mjs` in production), so the refresh cookie is first-party and unaffected
  by third-party-cookie blocking.

---

## 6. Database design

```mermaid
erDiagram
  USER ||--o{ REFRESH_TOKEN : has
  USER ||--o{ NOTIFICATION : receives
  CATEGORY ||--o{ PRODUCT : groups
  SUPPLIER ||--o{ PRODUCT : "preferred supplier of"
  SUPPLIER ||--o{ PURCHASE_ORDER : fulfils
  CUSTOMER ||--o{ SALES_ORDER : places
  SALES_ORDER ||--|{ SALES_ORDER_ITEM : contains
  PURCHASE_ORDER ||--|{ PURCHASE_ORDER_ITEM : contains
  PRODUCT ||--o{ SALES_ORDER_ITEM : "sold as"
  PRODUCT ||--o{ PURCHASE_ORDER_ITEM : "bought as"
  PRODUCT ||--o{ STOCK_ADJUSTMENT : "adjusted by"
  PRODUCT ||--o{ STOCK_MOVEMENT : "moves in"
  SALES_ORDER ||--o{ STOCK_MOVEMENT : causes
  PURCHASE_ORDER ||--o{ STOCK_MOVEMENT : causes
  STOCK_ADJUSTMENT ||--o| STOCK_MOVEMENT : causes
  USER ||--o{ SALES_ORDER : creates
  USER ||--o{ PURCHASE_ORDER : creates
  USER ||--o{ STOCK_ADJUSTMENT : "records / reviews"
```

| Table | Purpose | Key columns and constraints |
| --- | --- | --- |
| `users` | Team members | `email` unique, `password_hash`, `role` (ADMIN/MANAGER/STAFF), `status` |
| `refresh_tokens` | Sessions | `token_hash` unique, `family_id`, `expires_at`, `revoked_at`; cascade with user |
| `store_settings` | Single settings row | `id = 1` enforced by CHECK; store profile, `currency`, `low_stock_alerts_enabled`, `default_reorder_threshold` |
| `categories` | Product groups | `name` unique |
| `suppliers` | Vendors | `name` unique, contact fields, `lead_time_days`, `status` |
| `products` | Catalog and current stock | `sku` unique, `category_id` → categories (restrict), `supplier_id` → suppliers (set null), `unit_price`, `cost_price`, `quantity_on_hand` (CHECK ≥ 0), `reorder_level` (nullable = use default), `status` |
| `customers` | Buyers | `email` unique when present |
| `sales_orders` | Customer orders | `number` unique sequence (shown as `SO-1001`), `customer_id`, `status`, `total`, `item_count`, `placed_at`, `fulfilled_at`, `cancelled_at`, `created_by_id` |
| `sales_order_items` | Order lines | unique (`order_id`, `product_id`), `quantity` > 0, `unit_price`, `line_total` |
| `purchase_orders` | Supplier orders | `number` unique sequence (`PO-1001`), `supplier_id`, `status`, `expected_at`, `total`, `confirmed_at`, `received_at`, `created_by_id` |
| `purchase_order_items` | PO lines | unique (`purchase_order_id`, `product_id`), `quantity` > 0, `received_quantity`, `unit_cost`, `line_total` |
| `stock_adjustments` | Manual changes | `number` unique sequence (`ADJ-1001`), `product_id`, `reason`, signed `quantity` ≠ 0, `status` (PENDING/APPROVED/REJECTED), `created_by_id`, `reviewed_by_id` |
| `stock_movements` | Append-only ledger | `product_id`, `type` (OPENING_BALANCE / PURCHASE_RECEIPT / SALE / ADJUSTMENT), signed `quantity`, `balance_after`, `unit_cost`, source reference (order, PO or adjustment), `created_by_id` |
| `notifications` | Per-user alerts | `user_id`, `type`, `title`, `message`, `link`, `read_at` |

Conventions: UUID v7 primary keys, `snake_case` in the database and `camelCase` in code,
`created_at` / `updated_at` on every mutable table, money as `DECIMAL(12,2)`, foreign keys indexed,
and indexes on every column used for filtering or sorting (status, dates, names, stock quantity).
Records that carry history (products with movements, customers with orders, suppliers with
purchase orders) cannot be deleted — they are archived or deactivated instead.

---

## 7. API surface

Base path `/api/v1`. Interactive documentation at `/api/docs`.

| Area | Endpoints |
| --- | --- |
| Health | `GET /health` · `GET /health/ready` |
| Auth | `POST /auth/login` · `POST /auth/signup` · `GET /auth/signup-status` · `POST /auth/forgot-password` · `POST /auth/reset-password` · `POST /auth/refresh` · `POST /auth/logout` · `GET /auth/me` · `PATCH /auth/me` · `POST /auth/change-password` |
| Users | `GET /users` · `POST /users` · `PATCH /users/:id` · `POST /users/:id/reset-password` |
| Settings | `GET /settings` · `PATCH /settings` |
| Categories | `GET /categories` · `POST` · `PATCH /:id` · `DELETE /:id` |
| Suppliers | `GET /suppliers` · `GET /suppliers/stats` · `GET /:id` · `POST` · `PATCH /:id` · `DELETE /:id` |
| Products | `GET /products` · `GET /products/stats` · `GET /:id` · `GET /:id/movements` · `POST` · `PATCH /:id` · `DELETE /:id` |
| Customers | `GET /customers` · `GET /customers/stats` · `GET /:id` · `POST` · `PATCH /:id` · `DELETE /:id` |
| Orders | `GET /orders` · `GET /orders/stats` · `GET /:id` · `POST` · `POST /:id/process` · `POST /:id/fulfill` · `POST /:id/cancel` |
| Purchase orders | `GET /purchase-orders` · `GET /purchase-orders/stats` · `GET /:id` · `POST` · `PATCH /:id` · `DELETE /:id` · `POST /:id/confirm` · `POST /:id/ship` · `POST /:id/receive` · `POST /:id/cancel` |
| Stock adjustments | `GET /stock-adjustments` · `GET /stock-adjustments/stats` · `POST` · `POST /:id/approve` · `POST /:id/reject` |
| Stock movements | `GET /stock-movements` |
| Analytics | `GET /analytics/overview` · `GET /analytics/summary` · `GET /analytics/inventory-value-trend` · `GET /analytics/stock-by-category` · `GET /analytics/stock-movement` · `GET /analytics/workspace-summary` |
| Reports | `GET /reports` · `GET /reports/:key/download?format=csv\|pdf` · `GET /exports/:dataset` |
| Notifications | `GET /notifications` · `GET /notifications/unread-count` · `POST /:id/read` · `POST /read-all` |
| Search | `GET /search?q=` |

---

## 8. UI design system

### 8.1 Tokens

| Token | Value | Used for |
| --- | --- | --- |
| `primary` | `#0F7A56` | Primary buttons, active navigation, lead stat card, links |
| `forest` | `#0B3B2E` | Headings, trend-chart surface |
| `accent` | `#F5A524` | Chart highlight line, active marker, avatar |
| `surface` | `#F1F5F2` | Sidebar, quiet stat cards, table headers |
| `background` / `card` | `#FFFFFF` | Page and cards |
| `border` | `#DBE5DF` | Hairlines |
| `foreground` / `muted-foreground` | `#12241D` / `#5B6F66` | Body text / secondary text |
| Status | success, warning, danger, info, neutral — each a soft tint with a dark text of the same hue | Badges, deltas |
| Radius | 12 px cards · 8 px controls · full pills | |
| Shadow | One soft level for cards, one for overlays | |

Typography: **Sora** (display — page titles 30/36, card titles 18, stat numerals 28 with
tabular figures) and **Manrope** (text — 14 px base, 12 px micro-labels in uppercase with 0.08em
tracking). Both self-hosted; no third-party font requests.

### 8.2 Component library

- **Primitives (shadcn/ui):** button, input, textarea, label, select, checkbox, switch, dialog,
  alert dialog, sheet, dropdown menu, popover, tooltip, tabs, badge, card, table, skeleton,
  separator, avatar, command, calendar, scroll area, sonner (toasts), form.
- **Application components:** `AppShell`, `Sidebar`, `Header`, `MobileTabBar`, `PageHeader`,
  `StatCard` / `StatGrid`, `DataTable` (sorting, loading skeleton, empty and error states, mobile
  card rendering), `Pagination`, `SearchInput`, `FilterChips`, `FilterSelect`, `DateRangePicker`,
  `StatusBadge`, `StockLevelBar`, `ConfirmDialog`, `EmptyState`, `ErrorState`, `FormSheet`,
  `LineItemsEditor`, `EntityCombobox` (async search), `Money`, `DateText`, `ChartCard`.

### 8.3 Responsive behaviour

| Breakpoint | Layout |
| --- | --- |
| ≥ 1024 px | Fixed 248 px sidebar, header with breadcrumb, search, date range, notifications, profile |
| 640–1023 px | Sidebar becomes a slide-over drawer; stat cards in two columns; tables keep priority columns |
| < 640 px | Bottom tab bar (*Overview · Inventory · Orders · Analytics · More*); tables become stacked cards; filters become horizontally scrolling chips; forms are single-column full-height sheets; lead stat card spans full width |

Every interactive element has hover, focus-visible, disabled and loading states. Destructive
actions ask for confirmation. Every mutation reports success or failure with a toast. Every list
has loading skeletons, an empty state with a next step, and an error state with retry.

---

## 9. Delivery phases

### Phase 1 — Analysis and planning ✅

- [x] Analyse the desktop and mobile prototypes
- [x] Derive the feature list and record assumptions
- [x] Define modules, relationships, database schema and API surface
- [x] Define the design system and responsive rules
- [x] Confirm the toolchain against the hosting target

### Phase 2 — UI foundation ✅

- [x] pnpm workspace, shared tooling (TypeScript, Prettier, ESLint), environment templates
- [x] React + Vite app with Tailwind CSS and shadcn/ui
- [x] Design tokens, fonts and the primitive component set
- [x] Application components: stat cards, data table, pagination, filters, badges, states
- [x] Shell: sidebar, header, breadcrumbs, mobile tab bar, *More* hub
- [x] Central API client (typed, token handling, refresh, error normalisation) and query setup
- [x] Overview dashboard UI against the typed API contract

> The dashboard is built directly against the API contract from section 7 rather than throwaway
> mock fixtures, so it shows live data as soon as Phase 3 lands.

### Phase 3 — Backend foundation ✅

- [x] NestJS app: configuration, validation pipe, exception filter, response envelope, logging
- [x] Prisma schema, initial migration, constraints, seed (admin user, settings, demo data)
- [x] Local PostgreSQL without Docker (`pnpm dev:db`) plus a docker-compose alternative
- [x] Authentication: login, refresh rotation, logout, guards, roles, rate limiting
- [x] Swagger documentation, health endpoints

### Phase 4 — Feature development ✅

Each module is finished end to end — API, validation, UI, integration, error handling, tests —
before the next begins. Order follows data dependencies.

- [x] 4.1 Settings and team management
- [x] 4.2 Categories and suppliers
- [x] 4.3 Products and the stock ledger
- [x] 4.4 Stock adjustments and the review queue
- [x] 4.5 Customers and orders
- [x] 4.6 Purchase orders and receiving
- [x] 4.7 Overview and analytics
- [x] 4.8 Reports and data export
- [x] 4.9 Notifications and global search

### Phase 5 — Integration and refinement (in progress)

- [x] End-to-end workflow check: purchase → receive → sell → fulfil → adjust → report
- [x] Responsive pass at 375 and 1440 px on every page; no horizontal overflow, no console or API errors
- [x] Responsive pass at 768 and 1024 px (tablet drawer layout)
- [x] Visual consistency pass across modules
- [x] Security review: authorisation on every route, no sensitive fields in responses, headers, CORS (automated tests cover roles and token handling; an independent review is still recommended)
- [x] Route-level code splitting, indexes on every filter and sort column
- [ ] Load test with a realistic catalog size (analytics replay the ledger in memory per request)
- [x] Documentation: README, setup, environment, deployment notes
- [x] First deployment to Clouzark (web, API and database), 18 December 2026: https://stockwise-web.clouzark.app
- [x] Docker image builds verified (both images built and deployed by Clouzark)

---

## 10. Testing strategy

| Level | Tool | Covers |
| --- | --- | --- |
| API unit | Jest | Pure rules: stock status, average cost, pagination, CSV building, metric formulas |
| API integration | Jest + Supertest against real PostgreSQL | Auth (login, refresh rotation, reuse detection, roles) · product validation · receive a purchase order → stock, cost and ledger · create and fulfil an order → stock and ledger · overselling refused · adjustment review flow · negative stock refused · delete guards |
| Web unit | Vitest | API client (refresh and retry), formatters, form schemas |
| Manual / scripted UI | Browser at four viewport widths | Layout, overflow, states |

---

## 11. Deployment readiness

Development comes first; the build stays deployment-independent and is configured entirely through
environment variables (`.env.example` in each app).

| Part | Target | Prepared by |
| --- | --- | --- |
| Web | Clouzark Docker project | `docker/Dockerfile.web`: the built app served by `apps/web/server.mjs` (SPA fallback, asset caching, `/api` forwarded to the API) |
| API | Clouzark Docker project | `docker/Dockerfile.api` with a `runtime` target, port 4000, health check `GET /api/v1/health/ready` |
| Database | Clouzark Postgres | Prisma migrations applied with `prisma migrate deploy` |

Release order: back up the database → apply migrations → deploy the API → deploy the web app.

---

## 12. Open questions

1. **Feature list** — is there a document to check section 3 against?
2. **Assumptions 3, 5, 6 and 10** (when stock is deducted, single-step receiving, average costing,
   who must approve adjustments) carry the most business weight. Are they right for the client?
3. **Email** — password-reset emails are built (they need `SMTP_URL`). Should low-stock alerts and
   new-member invitations also go out by email?
4. **Tax, discounts and shipping** on orders are not shown in the prototype and are not built.
   Needed?
