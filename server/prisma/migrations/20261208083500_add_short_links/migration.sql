-- Non-destructive migration: add ShortLink table for /r/:slug redirects
CREATE TABLE IF NOT EXISTS "ShortLink" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "targetUrl" TEXT NOT NULL,
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShortLink_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ShortLink_slug_key" ON "ShortLink"("slug");
CREATE INDEX IF NOT EXISTS "ShortLink_shopId_isActive_idx" ON "ShortLink"("shopId", "isActive");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ShortLink_shopId_fkey'
    ) THEN
        ALTER TABLE "ShortLink" ADD CONSTRAINT "ShortLink_shopId_fkey"
        FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
