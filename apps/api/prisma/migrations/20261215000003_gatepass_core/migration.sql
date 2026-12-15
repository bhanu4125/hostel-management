-- CreateEnum
CREATE TYPE "GatePassType" AS ENUM ('DAY_OUTING', 'OVERNIGHT', 'HOME_LEAVE');

-- AlterEnum: add CANCELLED to GatePassStatus (PostgreSQL 12+ allows ADD VALUE in a transaction only outside? plain statement is safe here as the value is not used in this migration)
ALTER TYPE "GatePassStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

-- AlterTable
ALTER TABLE "GatePass" ADD COLUMN "type" "GatePassType" NOT NULL DEFAULT 'DAY_OUTING';
