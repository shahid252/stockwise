-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('UDHAAR_SALE', 'PAYMENT', 'CORRECTION');

-- CreateTable
CREATE TABLE "customer_ledger_entries" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "type" "LedgerEntryType" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "balance_after" DECIMAL(14,2) NOT NULL,
    "sales_order_id" UUID,
    "note" VARCHAR(300),
    "idempotency_key" VARCHAR(80),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_ledger_entries_sales_order_id_key" ON "customer_ledger_entries"("sales_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_ledger_entries_idempotency_key_key" ON "customer_ledger_entries"("idempotency_key");

-- CreateIndex
CREATE INDEX "customer_ledger_entries_customer_id_created_at_idx" ON "customer_ledger_entries"("customer_id", "created_at");

-- AddForeignKey
ALTER TABLE "customer_ledger_entries" ADD CONSTRAINT "customer_ledger_entries_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_ledger_entries" ADD CONSTRAINT "customer_ledger_entries_sales_order_id_fkey" FOREIGN KEY ("sales_order_id") REFERENCES "sales_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_ledger_entries" ADD CONSTRAINT "customer_ledger_entries_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- The account is append-only: a line can never be edited or deleted, only corrected by a new line.
CREATE FUNCTION "customer_ledger_entries_append_only"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'customer_ledger_entries is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "customer_ledger_entries_no_change"
BEFORE UPDATE OR DELETE ON "customer_ledger_entries"
FOR EACH ROW EXECUTE FUNCTION "customer_ledger_entries_append_only"();
