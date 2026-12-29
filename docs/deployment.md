# Deploying Stockwise

Written for whoever deploys or releases Stockwise. Everything runs on **Clouzark**: the web app
and the API are two Docker projects built from this repository, and the data lives in a Clouzark
PostgreSQL database. The setup follows the RAVIYA project's Clouzark procedure.

Live: **https://stockwise-web.clouzark.app** (API: https://stockwise-api.clouzark.app).

| Part | Clouzark project | Built from |
| --- | --- | --- |
| Web | `stockwise-web` (Docker) | `docker/Dockerfile.web`, target `runtime`, port 8080, health check `/healthz` |
| API | `stockwise-api` (Docker) | `docker/Dockerfile.api`, target `runtime`, port 4000, health check `/api/v1/health/ready` |
| Database | `stockwise-db` (PostgreSQL) | Prisma migrations in `apps/api/prisma/migrations` |

**Every push to `main` deploys both projects to production.**

## How the pieces talk

The browser only ever talks to the web origin. `apps/web/server.mjs` serves the built app and
forwards `/api/*` to the API, so the HttpOnly refresh cookie is first-party and CORS stays off.
Because every browser request reaches the API from the web server, the web server also sends the
visitor's IP with a shared secret (`WEB_PROXY_SECRET`); the API trusts that IP only when the
secret matches, so rate limits apply per visitor.

## Environment variables

Set with `clouzark env add <KEY> -p <project>` (the value is read from stdin, so it does not land
in shell history). List names with `clouzark env ls -p <project>`; values stay hidden.

**stockwise-api**

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | The database's **direct** connection string (`clouzark db url --db stockwise-db`), not the pooled one |
| `JWT_ACCESS_SECRET` | 48+ random characters, unique to this environment |
| `WEB_PROXY_SECRET` | 48+ random characters; the same value as on `stockwise-web` |
| `SWAGGER_ENABLED` | `false` unless the API docs should be public |
| `SMTP_URL` | Your mail provider's SMTP URL, e.g. `smtp://user:password@smtp.example.com:587`. Without it **forgot-password sends no email** (admins can still reset passwords in Settings › Team) |
| `MAIL_FROM` | The From address, e.g. `Stockwise <no-reply@yourdomain.com>` |
| `PUBLIC_APP_URL` | The public web address, e.g. `https://stockwise-web.clouzark.app`. Reset emails link here |
| `RESET_TOKEN_TTL_MINUTES` | How long a reset link works. Default `60` |
| `ALLOW_SIGNUP` | `true` (the default). Set `false` to close sign-up. When on, anyone can open their own shop from the sign-in page: each sign-up gets a **separate workspace** and becomes its admin, and cannot see any other shop's data |
| `CORS_ALLOWED_ORIGINS` | Empty |

**stockwise-web**

| Variable | Value |
| --- | --- |
| `API_ORIGIN` | `https://stockwise-api.clouzark.app` |
| `WEB_PROXY_SECRET` | The same value as on `stockwise-api` |
| `TRUST_PROXY_HOPS` | `1` (Clouzark's load balancer in front of the web server) |

Both servers refuse to start on a missing or malformed variable and print its name, never its
value.

## First-time setup (done on 18 December 2026)

1. `clouzark db create stockwise-db --no-link`
2. Apply migrations and create the first admin from a development machine, over the direct URL:

   ```bash
   DATABASE_URL='<direct url>' pnpm db:deploy
   DATABASE_URL='<direct url>' SEED_DEMO_DATA=false \
     SEED_ADMIN_EMAIL='<address>' SEED_ADMIN_PASSWORD='<strong temporary password>' pnpm db:seed
   ```

   `prisma/seed.ts` loads `apps/api/.env` as well, so always pass every `SEED_*` value on the
   command line. Sign in, change the password under Settings › Account.
3. Create the two Docker projects with `clouzark projects create` (repository root as `--root`,
   the Dockerfile, target `runtime`, port and health check from the table above), then set the
   variables and redeploy each project.

## Releasing a new version

1. Back up the database: `clouzark db backups create --db stockwise-db`.
2. If the release has new migrations, apply them with `pnpm db:deploy` and the direct URL
   **before** pushing to `main`, because the push deploys the API.
3. Push to `main`. Watch `clouzark deployments ls -p stockwise-api` and `-p stockwise-web`.
4. Check `https://stockwise-api.clouzark.app/api/v1/health/ready` and sign in on the web app.

## Things to know

- Follow long builds with `--no-wait` and `clouzark deployments ls`; the foreground wait can hang.
- Clouzark keeps no runtime log for a deployment that fails to start. Run the image's command
  locally against the same settings to find the cause (`node apps/web/server.mjs` with
  `API_ORIGIN` set, or `node apps/api/dist/main.js`).
- Roll back with `clouzark promote <previous deployment id>` (or `clouzark rollback`).
- Run one API instance: rate-limit counters are kept in memory.

## Workspaces (one per shop)

Every shop has its own workspace. Everything a shop owns (products, categories, suppliers, customers, orders, purchase orders, stock adjustments, the udhaar account, users and settings) carries a `workspace_id`, and the API limits every query to the signed-in user's workspace. A query that forgets the workspace is refused, not run unrestricted.

- **Migration `workspaces`:** existing data becomes one workspace (nothing is deleted); the people who already have accounts stay in it. Run `pnpm db:deploy` as usual. Order, purchase-order and adjustment numbers now count from 1001 in each shop.
- **Sign-up:** opens a new workspace with the person as its admin. Further team members are added by that admin in Settings › Team and always join the admin's own shop. An email address belongs to one account in total.
- **First admin (seed):** `pnpm db:seed` creates the first admin in the existing workspace, or in a new one on an empty database.
