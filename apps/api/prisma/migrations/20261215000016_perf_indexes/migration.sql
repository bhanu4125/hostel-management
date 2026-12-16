-- CreateIndex
CREATE INDEX "GatePass_status_expectedReturnAt_idx" ON "GatePass"("status", "expectedReturnAt");

-- CreateIndex
CREATE INDEX "Complaint_status_resolvedAt_idx" ON "Complaint"("status", "resolvedAt");

-- CreateIndex
CREATE INDEX "FeeInvoice_semester_status_idx" ON "FeeInvoice"("semester", "status");

-- CreateIndex
CREATE INDEX "AuditLog_entity_createdAt_idx" ON "AuditLog"("entity", "createdAt");
