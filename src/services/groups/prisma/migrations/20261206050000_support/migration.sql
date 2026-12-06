CREATE TYPE "thread_status" AS ENUM ('open', 'claimed', 'closed');

CREATE TABLE "support_thread" (
    "id" UUID NOT NULL,
    "member_id" TEXT NOT NULL,
    "status" "thread_status" NOT NULL DEFAULT 'open',
    "claimed_by" TEXT,
    "assessment_id" TEXT NOT NULL,
    "opened_at" TIMESTAMPTZ NOT NULL,
    "claimed_at" TIMESTAMPTZ,
    "closed_at" TIMESTAMPTZ,

    CONSTRAINT "support_thread_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_message" (
    "id" UUID NOT NULL,
    "thread_id" UUID NOT NULL,
    "sender_id" TEXT,
    "text" VARCHAR(2000) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "support_message_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "support_message_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "support_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "support_thread_member_id_key" ON "support_thread"("member_id");
CREATE INDEX "support_thread_status_opened_at_idx" ON "support_thread"("status", "opened_at");
CREATE INDEX "support_thread_claimed_by_idx" ON "support_thread"("claimed_by");
CREATE INDEX "support_message_thread_id_created_at_idx" ON "support_message"("thread_id", "created_at");
CREATE INDEX "support_message_sender_id_idx" ON "support_message"("sender_id");
