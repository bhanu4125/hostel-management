-- AlterEnum
ALTER TYPE "ComplaintCategory" ADD VALUE IF NOT EXISTS 'HOUSEKEEPING';
ALTER TYPE "ComplaintCategory" ADD VALUE IF NOT EXISTS 'FURNITURE';

-- AlterEnum
ALTER TYPE "ComplaintStatus" ADD VALUE IF NOT EXISTS 'ASSIGNED';

-- AlterTable
ALTER TABLE "Complaint" ADD COLUMN "blockId" UUID;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "Block"("id") ON DELETE SET NULL ON UPDATE CASCADE;
