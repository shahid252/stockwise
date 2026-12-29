-- Every shop gets its own workspace. Existing data becomes ONE workspace (nothing is deleted).

CREATE TABLE "workspaces" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "next_sales_order_number" INTEGER NOT NULL DEFAULT 1001,
    "next_purchase_order_number" INTEGER NOT NULL DEFAULT 1001,
    "next_adjustment_number" INTEGER NOT NULL DEFAULT 1001,
    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- The workspace that adopts everything that exists today (only if anything exists).
INSERT INTO "workspaces" ("id")
SELECT gen_random_uuid()
WHERE EXISTS (SELECT 1 FROM "users") OR EXISTS (SELECT 1 FROM "products")
   OR EXISTS (SELECT 1 FROM "customers") OR EXISTS (SELECT 1 FROM "store_settings");

ALTER TABLE "users" ADD COLUMN "workspace_id" UUID;
UPDATE "users" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "users" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "users" ADD CONSTRAINT "users_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "users_workspace_id_idx" ON "users"("workspace_id");

ALTER TABLE "categories" ADD COLUMN "workspace_id" UUID;
UPDATE "categories" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "categories" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "categories" ADD CONSTRAINT "categories_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "categories_workspace_id_idx" ON "categories"("workspace_id");

ALTER TABLE "suppliers" ADD COLUMN "workspace_id" UUID;
UPDATE "suppliers" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "suppliers" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "suppliers_workspace_id_idx" ON "suppliers"("workspace_id");

ALTER TABLE "products" ADD COLUMN "workspace_id" UUID;
UPDATE "products" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "products" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "products" ADD CONSTRAINT "products_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "products_workspace_id_idx" ON "products"("workspace_id");

ALTER TABLE "customers" ADD COLUMN "workspace_id" UUID;
UPDATE "customers" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "customers" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "customers" ADD CONSTRAINT "customers_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "customers_workspace_id_idx" ON "customers"("workspace_id");

-- The udhaar table blocks updates on purpose; allow this one-time backfill, then switch the guard back on.
ALTER TABLE "customer_ledger_entries" DISABLE TRIGGER "customer_ledger_entries_no_change";
ALTER TABLE "customer_ledger_entries" ADD COLUMN "workspace_id" UUID;
UPDATE "customer_ledger_entries" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "customer_ledger_entries" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "customer_ledger_entries" ENABLE TRIGGER "customer_ledger_entries_no_change";
ALTER TABLE "customer_ledger_entries" ADD CONSTRAINT "customer_ledger_entries_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "customer_ledger_entries_workspace_id_idx" ON "customer_ledger_entries"("workspace_id");

ALTER TABLE "sales_orders" ADD COLUMN "workspace_id" UUID;
UPDATE "sales_orders" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "sales_orders" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "sales_orders_workspace_id_idx" ON "sales_orders"("workspace_id");

ALTER TABLE "sales_order_items" ADD COLUMN "workspace_id" UUID;
UPDATE "sales_order_items" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "sales_order_items" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "sales_order_items" ADD CONSTRAINT "sales_order_items_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "sales_order_items_workspace_id_idx" ON "sales_order_items"("workspace_id");

ALTER TABLE "purchase_orders" ADD COLUMN "workspace_id" UUID;
UPDATE "purchase_orders" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "purchase_orders" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "purchase_orders_workspace_id_idx" ON "purchase_orders"("workspace_id");

ALTER TABLE "purchase_order_items" ADD COLUMN "workspace_id" UUID;
UPDATE "purchase_order_items" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "purchase_order_items" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "purchase_order_items_workspace_id_idx" ON "purchase_order_items"("workspace_id");

ALTER TABLE "stock_adjustments" ADD COLUMN "workspace_id" UUID;
UPDATE "stock_adjustments" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "stock_adjustments" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "stock_adjustments" ADD CONSTRAINT "stock_adjustments_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_adjustments_workspace_id_idx" ON "stock_adjustments"("workspace_id");

ALTER TABLE "stock_movements" ADD COLUMN "workspace_id" UUID;
UPDATE "stock_movements" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
ALTER TABLE "stock_movements" ALTER COLUMN "workspace_id" SET NOT NULL;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_movements_workspace_id_idx" ON "stock_movements"("workspace_id");

-- Settings: one row per workspace (the old "only id 1" rule goes away).
ALTER TABLE "store_settings" DROP CONSTRAINT IF EXISTS "store_settings_singleton";
ALTER TABLE "store_settings" ADD COLUMN "workspace_id" UUID;
UPDATE "store_settings" SET "workspace_id" = (SELECT "id" FROM "workspaces" LIMIT 1);
DELETE FROM "store_settings" WHERE "workspace_id" IS NULL;
ALTER TABLE "store_settings" ALTER COLUMN "workspace_id" SET NOT NULL;
CREATE UNIQUE INDEX "store_settings_workspace_id_key" ON "store_settings"("workspace_id");
ALTER TABLE "store_settings" ADD CONSTRAINT "store_settings_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE SEQUENCE "store_settings_id_seq" OWNED BY "store_settings"."id";
SELECT setval('store_settings_id_seq', COALESCE((SELECT MAX("id") FROM "store_settings"), 0) + 1, false);
ALTER TABLE "store_settings" ALTER COLUMN "id" SET DEFAULT nextval('store_settings_id_seq');

-- Display numbers are per shop now.
ALTER TABLE "sales_orders" ALTER COLUMN "number" DROP DEFAULT;
ALTER TABLE "purchase_orders" ALTER COLUMN "number" DROP DEFAULT;
ALTER TABLE "stock_adjustments" ALTER COLUMN "number" DROP DEFAULT;
DROP SEQUENCE IF EXISTS "sales_orders_number_seq";
DROP SEQUENCE IF EXISTS "purchase_orders_number_seq";
DROP SEQUENCE IF EXISTS "stock_adjustments_number_seq";
UPDATE "workspaces" SET
  "next_sales_order_number" = GREATEST(1001, COALESCE((SELECT MAX("number") + 1 FROM "sales_orders"), 1001)),
  "next_purchase_order_number" = GREATEST(1001, COALESCE((SELECT MAX("number") + 1 FROM "purchase_orders"), 1001)),
  "next_adjustment_number" = GREATEST(1001, COALESCE((SELECT MAX("number") + 1 FROM "stock_adjustments"), 1001));

-- Uniqueness is per shop: two shops may both have SKU "CABLE-1".
DROP INDEX "sales_orders_number_key";
DROP INDEX "purchase_orders_number_key";
DROP INDEX "stock_adjustments_number_key";
DROP INDEX "categories_name_key";
DROP INDEX "suppliers_name_key";
DROP INDEX "products_sku_key";
DROP INDEX "customers_email_key";
CREATE UNIQUE INDEX "sales_orders_workspace_id_number_key" ON "sales_orders"("workspace_id", "number");
CREATE UNIQUE INDEX "purchase_orders_workspace_id_number_key" ON "purchase_orders"("workspace_id", "number");
CREATE UNIQUE INDEX "stock_adjustments_workspace_id_number_key" ON "stock_adjustments"("workspace_id", "number");
CREATE UNIQUE INDEX "categories_workspace_id_name_key" ON "categories"("workspace_id", "name");
CREATE UNIQUE INDEX "suppliers_workspace_id_name_key" ON "suppliers"("workspace_id", "name");
CREATE UNIQUE INDEX "products_workspace_id_sku_key" ON "products"("workspace_id", "sku");
CREATE UNIQUE INDEX "customers_workspace_id_email_key" ON "customers"("workspace_id", "email");
CREATE INDEX "sales_orders_workspace_id_placed_at_idx" ON "sales_orders"("workspace_id", "placed_at");
