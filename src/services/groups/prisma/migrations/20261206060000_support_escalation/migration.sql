ALTER TABLE "support_thread" ADD COLUMN "last_escalated_at" TIMESTAMPTZ;
UPDATE "support_thread" SET "last_escalated_at" = "opened_at";
ALTER TABLE "support_thread" ALTER COLUMN "last_escalated_at" SET NOT NULL;
