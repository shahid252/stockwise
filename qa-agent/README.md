# StockWise QA agent

Separate from the app. Drives the real UI in your installed Google Chrome via `playwright-core`.
It starts its **own throwaway PostgreSQL**, API (port 4110) and web server (port 5174), so your
real data and dev servers are never touched, and stops everything when it finishes.

    cd qa-agent && npm install
    npm run doctor                                   # checks Node and Chrome
    npm run qa -- "Test authentication"              # real login, access control, sign-up
    npm run qa -- "Test product management"          # categories, suppliers, customers, products
    npm run qa -- "Test the entire application" --minutes 15

Only `localhost` is ever used. Output goes to `QA-REPORTS/` (git-ignored).

Run with no arguments for an interactive `qa>` prompt. `QA_HEADED=1` (optional `QA_SLOWMO=ms`)
shows the browser window; the default is headless.

## Status (honest)

- Modules: `auth`, `catalog`, `stock`, `sales`, `insights`, `cross` (137 tests in total).
- Output: Markdown + HTML run report, per-bug reports, screenshots, JSON logs and a bug ledger
  (`knowledge/bugs.json`, QA-NNN ids, history across runs). A test that fails is retried once;
  only a second failure is reported as confirmed. Severity labels are proposals, not verdicts.
- Last full run: 137 tests, 133 pass, 4 fail. One failure was a test mistake and is fixed
  (sales module re-run: 31/31), so 3 failing tests remain; they come from 2 real findings that
  are **not** fixed here:
  1. `POST /products` with a missing `sku`, `name` or `categoryId` (or `{}`) returns 500
     instead of 400 (probably `CreateProductDto` merging optional rules).
  2. Saving a category while offline leaves the button spinning with no message.
- Not covered: real WhatsApp, printers and email, Safari/Firefox, production data, the
  `workspaces` migration on real data.
- Once, in the first full run, the API stopped answering midway. It was not reproduced in later
  runs, so the cause is unknown; the agent now detects a crash and reports it.
