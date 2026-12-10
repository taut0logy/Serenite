ALTER TABLE "recipient" ADD COLUMN "suspended" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "suspended_version" BIGINT NOT NULL DEFAULT 0;

CREATE TABLE "announcement" (
    "id" UUID NOT NULL,
    "title" JSONB NOT NULL,
    "body" JSONB NOT NULL,
    "audience" TEXT NOT NULL,
    "channels" TEXT[],
    "service" BOOLEAN NOT NULL DEFAULT false,
    "send_at" TIMESTAMPTZ NOT NULL,
    "sent_at" TIMESTAMPTZ,
    "cancelled_at" TIMESTAMPTZ,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "announcement_send_at_idx" ON "announcement"("send_at");
CREATE INDEX "announcement_created_at_idx" ON "announcement"("created_at");
