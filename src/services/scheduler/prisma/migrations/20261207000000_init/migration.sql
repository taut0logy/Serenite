-- CreateEnum
CREATE TYPE "job_kind" AS ENUM ('tick_occurrences', 'tick_rematch', 'session_24h', 'session_15m', 'reassess');

-- CreateEnum
CREATE TYPE "job_status" AS ENUM ('pending', 'done', 'cancelled', 'expired');

-- CreateTable
CREATE TABLE "job" (
    "key" TEXT NOT NULL,
    "kind" "job_kind" NOT NULL,
    "due_at" TIMESTAMPTZ NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "job_status" NOT NULL,
    "version" BIGINT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "job_status_due_at_idx" ON "job"("status", "due_at");
