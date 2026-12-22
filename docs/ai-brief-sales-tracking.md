# Stockwise: AI briefing on the "How are sales tracked?" question

**Read this whole file before you answer or write any code.** It explains what Stockwise is, how it
works today, exactly what the owner is asking, and what is expected from you.

---

## 0. What you are being asked to do

The owner asked: *"This is an inventory system that tracks stock. How does the app know that sales
were made, and how does it track them? Which feature does that, or is there none?"*

Your job, in this order:

1. **Understand** the project from this file, then verify it against the real code (paths are given
   below; do not trust this file over the code if they disagree, and tell the owner about any
   difference).
2. **Explain the problem clearly** to the owner in plain, short language (they are a non-technical
   shop-software owner who reads Urdu/Hindi-English mixed; keep sentences simple).
3. **Propose solutions yourself.** Give 2 to 3 options, say which you recommend and why, list the
   exact files and database changes each option needs, the risks, and a rough size (small, medium,
   large).
4. **Ask the questions in section 8** where the answer changes the design.
5. **Stop and wait for the owner's approval.** Do not write or change code, run migrations, commit
   or push until the owner says to go ahead with a specific option.

---

## 1. The problem in one paragraph

Stockwise tracks stock. A sale is recorded only when a person **manually creates a Sales Order**
and moves it through *Pending → Processing → Fulfilled*; fulfilling it is what deducts stock and
writes the ledger entry. There is **no point-of-sale (POS) screen, no barcode scanning, no payment
recording, and no tax, discount or shipping**. So the system "knows" about a sale only if someone
enters it, and what it knows is *what left the shelf and at what price*, not *how the customer paid*
or the shop's cash position. For a real mobile shop that sells many small items all day, this is
slow and incomplete. The owner wants to know whether that gap is real, and what to do about it.

---

## 2. What Stockwise is

An inventory management dashboard for a single growing store. A premium SaaS-style web app:
products and stock levels, customer orders, supplier purchase orders, stock adjustments with a
traceable reason, analytics, exportable reports, and team access by role.

- **One workspace per deployment.** No multi-tenancy. Everyone who signs in sees the same shop's data.
- **One stock location.** No warehouses or bins.
- Source of truth for scope, rules and decisions: `plan.md` (repo root). Deployment: `docs/deployment.md`.
- Live site (runs `main`): https://stockwise-web.clouzark.app
- GitHub: `shahid252/stockwise`. Contributor branch: `zohaib-work`. Pull requests go to `main` and are
  merged by the owner (Shahid).

### Who is who
- **Shahid**: owns the repo and decides what is merged and deployed.
- **Zohaib**: employee doing the work and testing; the person you are most likely talking to.
- They are building this for a client; assume real shop owners (for example mobile shops in
  Pakistan) will use it.

---

## 3. Tech stack and repo layout

pnpm monorepo, Node 24, pnpm 12.

| Part | Path | Stack |
| --- | --- | --- |
| API | `apps/api` | NestJS 12, Prisma 7, PostgreSQL, JWT access token + rotating HttpOnly refresh cookie, Jest unit + integration tests |
| Web | `apps/web` | React 19, Vite, Tailwind CSS 4, shadcn/ui, TanStack Query, React Router, Vitest |
| Docs | `plan.md`, `docs/deployment.md` | |

Useful commands (run from the repo root):

```
pnpm dev:db            # embedded Postgres (local, port 54330)
pnpm dev               # API + web together
pnpm typecheck && pnpm lint && pnpm test
pnpm db:migrate        # create a migration (development only)
```

Local runtime: API on port **4010**, web on **5173** (proxying `/api` to the API). The admin login is
`admin@example.com`; its password is in `apps/api/.env` as `SEED_ADMIN_PASSWORD` (that file is
git-ignored; never print it into documents or pull requests).

### API conventions
Base path `/api/v1`, interactive docs at `/api/docs`. Responses are wrapped as `{ data: ... }`.
UUID v7 primary keys, `snake_case` in the database and `camelCase` in code, money as `DECIMAL(12,2)`.
Roles are enforced on the server with `@Roles()`; the web copy in `apps/web/src/lib/permissions.ts`
only decides what to show.

---

## 4. Roles

| Capability | Admin | Manager | Staff |
| --- | :-: | :-: | :-: |
| View all modules, analytics | yes | yes | yes |
| Create and progress orders; manage customers | yes | yes | yes |
| Record stock adjustments | yes | yes | yes (needs review) |
| Cancel orders; approve or reject adjustments | yes | yes | no |
| Manage products, categories, suppliers, purchase orders | yes | yes | no |
| Download reports and data exports | yes | yes | no |
| Workspace settings, team management | yes | no | no |

Sign-up (when `ALLOW_SIGNUP=true`) creates a **Staff** account only.

---

## 5. Modules and screens

Sidebar: Overview (`/dashboard`), Inventory (products and categories), Orders, Purchase orders,
Suppliers, Customers, Stock adjustments, Analytics, Reports, Settings (Workspace, Team, Account).
A public landing page lives at `/`. Sign-in, sign-up (two steps: details, then shop type),
forgot/reset password, and a "How to use Stockwise" setup guide for new users also exist.

Key behaviours:

- **Products:** SKU, name, category, supplier, selling price, cost price, reorder level, opening
  stock. Stock status: out of stock (0), low stock (at or below reorder level), in stock.
- **Purchase orders:** Draft → Confirmed → In transit → Received. Receiving adds stock and updates a
  moving-average cost.
- **Orders (sales):** see section 6.
- **Stock adjustments:** manual corrections with a reason (stock received, customer return, damaged
  goods, theft or loss, count correction, other). Staff entries need manager approval.
- **Analytics:** inventory value trend, stock by category, turnover rate, sell-through, units received
  vs shipped.
- **Reports (CSV and PDF):** inventory valuation, low-stock summary, **sales by product**, supplier
  delivery log, stock movement ledger, purchase order summary, customer summary, stock adjustment log.
- **Exports (CSV):** products, suppliers, customers, orders, purchase orders.
- **Notifications:** in-app low-stock alerts. **Search:** `Ctrl/Cmd + K`.

---

## 6. How a sale is recorded today (the core of the question)

Code: `apps/api/src/modules/orders/` (`orders.controller.ts`, `orders.service.ts`, `orders.dto.ts`)
and the stock engine in `apps/api/src/modules/inventory/` (`stock.service.ts`, `stock-rules.ts`).
Web: `apps/web/src/features/orders/` (`orders-page.tsx`, `order-form-page.tsx`, `order-detail-page.tsx`).
Tests: `apps/api/test/stock-workflow.int-spec.ts`.

Flow:

1. A person opens **Orders → New order**, picks a **customer**, adds **line items** (product and
   quantity). The unit price comes from the product's selling price; line totals and the order
   total are computed. Order numbers look like `SO-1001`.
2. **Creating** an order checks availability: quantity must not exceed *on hand minus what other open
   orders have already claimed*. Overselling is refused (HTTP 409).
3. Status flow is strict: **Pending → Processing → Fulfilled**. Only managers and admins can
   **cancel**, and a fulfilled order cannot be cancelled. A return is recorded as a stock adjustment
   with reason *Customer return*.
4. **Fulfilling** an order deducts stock. In one database transaction it reduces
   `products.quantity_on_hand` (never below zero, also enforced by a CHECK constraint) and appends a
   `stock_movements` row of type `SALE` with the signed quantity, the balance after, and the unit cost
   at that moment. This ledger is append-only and is the audit trail.
5. Low-stock notifications fire when a sale pushes a product to or below its reorder level.

Where sales then show up: Overview ("orders today vs yesterday"), Analytics (turnover, sell-through,
based on cost of goods sold from the ledger), Reports ("Sales by product", "Customer summary"),
Customers (order count, total spent, last order), Product detail (movement history).

Relevant data model (see `plan.md` section 6 and `apps/api/prisma/schema.prisma`): `sales_orders`
(number, customer_id, status, total, item_count, placed_at, fulfilled_at, cancelled_at,
created_by_id), `sales_order_items` (order, product, quantity, unit_price, line_total),
`stock_movements` (type OPENING_BALANCE / PURCHASE_RECEIPT / SALE / ADJUSTMENT, signed quantity,
balance_after, unit_cost, source reference), `customers`, `products`.

---

## 7. What is missing compared with a real shop's selling needs

Confirmed in `plan.md` and the code:

| Gap | Today | Why it matters for a shop |
| --- | --- | --- |
| Fast checkout / POS screen | None. Every sale is a multi-step order created by hand. | A mobile shop sells many accessories a day; three steps per sale is too slow. |
| Barcode or SKU scan | None. | Fast lookup, fewer wrong items. |
| Payments | Not recorded (no cash, card, bank transfer, on-credit/"udhaar", paid or unpaid). | The owner cannot see money collected or money owed. |
| Tax, discounts, shipping | Not built (`plan.md` open question 4). | Bills and totals will not match the real invoice. |
| Receipts or invoices | None. | Customers and the owner expect a printed or shared bill. |
| Customer required | Orders are created against a customer record. | Walk-in sales have no customer; the owner would have to invent one. |
| Returns | Only as a stock adjustment, not linked to the original sale or refund amount. | Refund tracking is weak. |
| Profit | Cost is tracked (moving average) but there is no gross-profit report per sale or per day. | Owners want daily profit, not only stock value. |
| Sales by day, hour, cashier | Only "sales by product" and "orders today vs yesterday". | Daily closing and staff accountability. |
| Offline use | None (web app needs a connection). | Shops often have unreliable internet. |

Not a gap (do not rebuild): the stock ledger, overselling protection, low-stock alerts, purchase
receiving and costing, reports, roles and auth. These work and are tested.

---

## 8. Questions to ask the owner before proposing a final design

Ask these (a few at a time, in simple language) and let the answers shape the options:

1. Is Stockwise meant to **stay an inventory tool** that the shop feeds with sales, or should it
   **become the shop's billing/POS system** too?
2. How many sales a day, and who makes them (owner, staff, both)? Is there one counter or several?
3. Do customers pay by **cash only**, or also card, bank transfer, mobile wallet, or **on credit**?
   Does the shop need to track money owed by customers?
4. Do bills need **tax or discounts**? Printed receipts, PDF, or WhatsApp share?
5. Are most sales to **walk-in customers** with no name, or to known customers?
6. Should it work **without internet**? Is barcode scanning (phone camera or scanner) wanted?
7. What does the owner want to see at the end of the day: items sold, cash in, profit?
8. Budget and timeline: a small improvement soon, or a bigger POS later?

---

## 9. Solution directions to evaluate (you decide, the owner approves)

These are starting points, not instructions. Improve or replace them.

- **Option A: "Quick sale" on top of Orders (small).** One screen: pick products (search by name or
  SKU), quantities, optional customer (default "Walk-in customer"), then one button that creates the
  order and runs *process + fulfil* in one transaction. Reuses the existing stock engine, ledger and
  reports. Likely touches `apps/api/src/modules/orders/*` (a single endpoint that wraps
  create + process + fulfil atomically), `apps/web/src/features/orders/*` (new screen and a sidebar
  entry), and tests next to `stock-workflow.int-spec.ts`.
- **Option B: Option A plus payments (medium).** Add a payment method and amount paid per sale
  (cash, card, bank, credit), a "paid / partly paid / unpaid" status, and an "amount owed" view per
  customer. Needs new columns or a `payments` table (migration) and changes to Customers and Reports.
- **Option C: A fuller POS (large).** Barcode scan, receipts or invoices, tax and discounts, returns
  linked to the original sale, daily closing report with profit, maybe offline mode. Several
  migrations and new reports.
- **Option D: Keep the app as is** and document that sales are entered through Orders, if the owner
  decides Stockwise is only for stock control.

For each option you propose, state: what the owner can do after it ships, the files and tables
touched, which existing rules it must respect (section 10), the tests you will add, and the size.

---

## 10. Rules the code and the work must respect

Business rules (full list in `plan.md` section 4):

- Stock changes **only** through the ledger, in the same transaction, and can never go below zero.
- Orders deduct stock at **fulfilment**; an order can only be created for available quantity.
- A fulfilled order cannot be cancelled; returns are stock adjustments.
- Roles are enforced on the server for every route.
- One workspace per deployment; money stored as exact decimals; days follow the viewer's time zone.

Working rules from the owner (follow these strictly):

- **Ask before anything outward-facing.** Do not commit, push, open or merge pull requests, run
  migrations on a shared database, or deploy unless the owner explicitly asks. Nothing goes to `main`
  or live without asking.
- **No fake or demo data** in the app unless the owner asks for it. Keep `SEED_DEMO_DATA=false`
  outside a throwaway local database. Remove any test data you create.
- **Do not change** existing dashboard behaviour, data or tests unless the change is the approved task.
- **Keep changes small and in scope.** Do only what was asked; do not restyle or rewrite other things.
- **No icons** on the public landing page. The in-app UI already uses the lucide icon set; new screens
  should match the existing design system (emerald `#3a7d5a`, deep green `#1b3a2d`, amber `#eba93f`,
  tint `#f1f7f3`; Space Grotesk headings, Inter body) and reuse existing components.
- Never print passwords or secrets in chat, docs or pull requests.
- Before calling work done: `pnpm typecheck`, `pnpm lint`, `pnpm test` and the web build must pass,
  and the feature must be tried in a real browser (including a phone-width screen).
- Report honestly: say what you could not finish or verify.

---

## 11. Known open items in the project (for context)

- Terms of Service and Privacy Policy are plain text; there are no pages.
- Reset-password and invitation emails need `SMTP_URL`; without it, nothing is sent.
- All sign-ups share one workspace, so a self-signed-up Staff user sees the shop's data. Approval or
  separate shops is undecided.
- The load test in `plan.md` has not been run. Pull request #2 is open for the owner to review.
- `plan.md` open questions still waiting on the owner: feature list document, business-rule
  assumptions 3, 5, 6 and 10, email alerts, and tax/discounts/shipping.

---

## 12. What a good answer from you looks like

1. A two-sentence plain-language explanation of the problem for the owner.
2. A short summary of how sales work today (section 6), checked against the code.
3. Your questions (section 8), only the ones that matter.
4. 2 to 3 options with a clear recommendation, files and data changes, risks, size, and tests.
5. "Tell me which option to build, and I will start." Then wait.
