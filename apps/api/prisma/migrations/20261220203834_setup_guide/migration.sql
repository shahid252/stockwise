-- AlterTable
ALTER TABLE "store_settings" ADD COLUMN     "configured_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "created_by_id" UUID,
ADD COLUMN     "setup_guide" JSONB;
