-- CreateEnum
CREATE TYPE "WaitlistStatus" AS ENUM ('WAITING', 'PROMOTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "WaitlistEntry" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "category" "RoomCategory" NOT NULL,
    "acType" "AcType",
    "status" "WaitlistStatus" NOT NULL DEFAULT 'WAITING',
    "promotedBedId" UUID,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WaitlistEntry_status_category_createdAt_idx" ON "WaitlistEntry"("status", "category", "createdAt");

-- CreateIndex
CREATE INDEX "WaitlistEntry_studentId_status_idx" ON "WaitlistEntry"("studentId", "status");

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_promotedBedId_fkey" FOREIGN KEY ("promotedBedId") REFERENCES "Bed"("id") ON DELETE SET NULL ON UPDATE CASCADE;
