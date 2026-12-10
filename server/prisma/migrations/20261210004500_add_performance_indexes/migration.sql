-- Non-destructive composite indexes for CustomerRecord, ReminderSequence, and ReminderAttempt
CREATE INDEX IF NOT EXISTS "CustomerRecord_customerId_deletedAt_purchaseDate_createdAt_idx"
ON "CustomerRecord"("customerId", "deletedAt", "purchaseDate", "createdAt");

CREATE INDEX IF NOT EXISTS "ReminderSequence_shopId_createdAt_idx"
ON "ReminderSequence"("shopId", "createdAt");

CREATE INDEX IF NOT EXISTS "ReminderSequence_customerId_status_eligibilityDate_idx"
ON "ReminderSequence"("customerId", "status", "eligibilityDate");

CREATE INDEX IF NOT EXISTS "ReminderAttempt_status_updatedAt_idx"
ON "ReminderAttempt"("status", "updatedAt");
