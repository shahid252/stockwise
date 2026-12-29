# StockWise QA agent (work in progress)

Separate from the app. Drives the real UI in your installed Google Chrome via `playwright-core`.
It starts its **own throwaway PostgreSQL**, API (port 4110) and web server (port 5174), so your
real data and dev servers are never touched, and stops everything when it finishes.

    cd qa-agent && npm install
    npm run doctor                                   # checks Node and Chrome
    npm run qa -- "Test authentication"              # real login, access control, sign-up
    npm run qa -- "Test product management"          # categories, suppliers, customers, products
    npm run qa -- "Test the entire application" --minutes 15

Only `localhost` is ever used. Output goes to `QA-REPORTS/` (git-ignored).

## Status (honest)

- Working: stack boot/teardown, discovery of all 18 screens, **auth** tests, **catalog** tests.
- Not written yet (empty placeholders that run nothing): `stock`, `sales`, `insights`, `cross`.
- Not built yet: HTML/Markdown reports, bug ledger and regression retests.
- The first catalog run had failures that are probably test mistakes (a set-up popup covering
  buttons); they are not confirmed app bugs and must be triaged. Two look real and need checking:
  `POST /products` with no category returns 500, and an empty body returns 409 instead of 400.
