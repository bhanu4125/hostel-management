-- CreateIndex
CREATE INDEX "Complaint_studentId_createdAt_idx" ON "Complaint"("studentId", "createdAt");
CREATE INDEX "Complaint_roomId_idx" ON "Complaint"("roomId");
CREATE INDEX "Complaint_blockId_idx" ON "Complaint"("blockId");
