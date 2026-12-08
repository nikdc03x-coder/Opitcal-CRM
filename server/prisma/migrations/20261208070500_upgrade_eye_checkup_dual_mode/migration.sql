-- Non-destructive migration for Dual-Mode Eye Checkup Reminders
ALTER TYPE "WhatsAppMode" ADD VALUE IF NOT EXISTS 'META_LIVE';
ALTER TYPE "SendingChannel" ADD VALUE IF NOT EXISTS 'META_CLOUD_API_LIVE';

DROP INDEX IF EXISTS "ReminderSequence_purchaseRecordId_key";

ALTER TABLE "ReminderSequence" ALTER COLUMN "purchaseRecordId" DROP NOT NULL;

ALTER TABLE "ReminderAttempt" ADD COLUMN IF NOT EXISTS "nextCheckupDate" DATE;
ALTER TABLE "ReminderAttempt" ADD COLUMN IF NOT EXISTS "metaErrorCode" INTEGER;

CREATE INDEX IF NOT EXISTS "ReminderSequence_purchaseRecordId_idx" ON "ReminderSequence"("purchaseRecordId");
