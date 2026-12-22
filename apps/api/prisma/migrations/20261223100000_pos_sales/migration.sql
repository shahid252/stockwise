-- CreateEnum
CREATE TYPE "PaymentType" AS ENUM ('CASH', 'UDHAAR');

-- AlterTable
ALTER TABLE "sales_order_items" ADD COLUMN     "discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "note" VARCHAR(200);

-- AlterTable
ALTER TABLE "sales_orders" ADD COLUMN     "discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "idempotency_key" VARCHAR(80),
ADD COLUMN     "payment_type" "PaymentType",
ALTER COLUMN "customer_id" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "sales_orders_idempotency_key_key" ON "sales_orders"("idempotency_key");
