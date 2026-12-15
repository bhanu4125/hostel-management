-- AlterTable
ALTER TABLE "GatePass" ADD COLUMN "checkedOutAt" TIMESTAMP(3);
ALTER TABLE "GatePass" ADD COLUMN "checkedOutById" UUID;
ALTER TABLE "GatePass" ADD COLUMN "checkedInById" UUID;

-- AddForeignKey
ALTER TABLE "GatePass" ADD CONSTRAINT "GatePass_checkedOutById_fkey" FOREIGN KEY ("checkedOutById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GatePass" ADD CONSTRAINT "GatePass_checkedInById_fkey" FOREIGN KEY ("checkedInById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
