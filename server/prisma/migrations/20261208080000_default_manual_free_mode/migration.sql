-- Set default WhatsApp reminder mode to MANUAL_FREE
ALTER TABLE "ShopReminderSetting" ALTER COLUMN "mode" SET DEFAULT 'MANUAL_FREE';
