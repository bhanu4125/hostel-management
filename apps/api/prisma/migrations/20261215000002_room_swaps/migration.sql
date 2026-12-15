-- CreateEnum
CREATE TYPE "RoomSwapType" AS ENUM ('MUTUAL', 'VACANT');

-- CreateEnum
CREATE TYPE "RoomSwapStatus" AS ENUM ('PENDING', 'ACCEPTED', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "RoomSwapRequest" (
    "id" UUID NOT NULL,
    "type" "RoomSwapType" NOT NULL,
    "status" "RoomSwapStatus" NOT NULL DEFAULT 'PENDING',
    "requesterId" UUID NOT NULL,
    "partnerId" UUID,
    "currentBedId" UUID NOT NULL,
    "targetBedId" UUID NOT NULL,
    "reason" TEXT,
    "rejectionReason" TEXT,
    "partnerAcceptedAt" TIMESTAMP(3),
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomSwapRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RoomSwapRequest_status_createdAt_idx" ON "RoomSwapRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "RoomSwapRequest_requesterId_status_idx" ON "RoomSwapRequest"("requesterId", "status");

-- CreateIndex
CREATE INDEX "RoomSwapRequest_partnerId_status_idx" ON "RoomSwapRequest"("partnerId", "status");

-- AddForeignKey
ALTER TABLE "RoomSwapRequest" ADD CONSTRAINT "RoomSwapRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomSwapRequest" ADD CONSTRAINT "RoomSwapRequest_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomSwapRequest" ADD CONSTRAINT "RoomSwapRequest_currentBedId_fkey" FOREIGN KEY ("currentBedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomSwapRequest" ADD CONSTRAINT "RoomSwapRequest_targetBedId_fkey" FOREIGN KEY ("targetBedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomSwapRequest" ADD CONSTRAINT "RoomSwapRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
