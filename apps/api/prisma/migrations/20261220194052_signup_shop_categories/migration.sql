-- AlterTable
ALTER TABLE "users" ADD COLUMN     "shop_categories" TEXT[] DEFAULT ARRAY[]::TEXT[];
