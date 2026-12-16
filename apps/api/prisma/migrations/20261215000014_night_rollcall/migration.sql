-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ON_LEAVE', 'ABSENT');

-- CreateTable
CREATE TABLE "NightAttendance" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "floorId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "markedById" UUID NOT NULL,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NightAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NightAttendance_date_floorId_studentId_key" ON "NightAttendance"("date", "floorId", "studentId");

-- CreateIndex
CREATE INDEX "NightAttendance_date_floorId_status_idx" ON "NightAttendance"("date", "floorId", "status");

-- AddForeignKey
ALTER TABLE "NightAttendance" ADD CONSTRAINT "NightAttendance_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "Floor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NightAttendance" ADD CONSTRAINT "NightAttendance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NightAttendance" ADD CONSTRAINT "NightAttendance_markedById_fkey" FOREIGN KEY ("markedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
