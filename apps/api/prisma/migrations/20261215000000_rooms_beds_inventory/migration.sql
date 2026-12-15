-- CreateEnum
CREATE TYPE "RoomCategory" AS ENUM ('SINGLE', 'DOUBLE', 'TRIPLE');

-- CreateEnum
CREATE TYPE "AcType" AS ENUM ('AC', 'NON_AC');

-- CreateEnum
CREATE TYPE "BedStatus" AS ENUM ('VACANT', 'OCCUPIED', 'RESERVED', 'MAINTENANCE');

-- AlterTable
ALTER TABLE "Room" ADD COLUMN "category" "RoomCategory" NOT NULL DEFAULT 'SINGLE';
ALTER TABLE "Room" ADD COLUMN "acType" "AcType" NOT NULL DEFAULT 'NON_AC';

-- Backfill category from the legacy capacity column.
UPDATE "Room" SET "category" = CASE "capacity"
  WHEN 1 THEN 'SINGLE'::"RoomCategory"
  WHEN 2 THEN 'DOUBLE'::"RoomCategory"
  WHEN 3 THEN 'TRIPLE'::"RoomCategory"
  ELSE "category" END;

-- AlterTable
ALTER TABLE "Bed" ADD COLUMN "assetTag" TEXT;
ALTER TABLE "Bed" ADD COLUMN "status" "BedStatus" NOT NULL DEFAULT 'VACANT';
ALTER TABLE "Bed" ADD COLUMN "maintenanceReason" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Bed_assetTag_key" ON "Bed"("assetTag");
