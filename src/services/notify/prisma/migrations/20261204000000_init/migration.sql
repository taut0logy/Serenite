-- CreateEnum
CREATE TYPE "delivery_status" AS ENUM ('sent', 'failed', 'suppressed', 'throttled');

-- CreateTable
CREATE TABLE "email_delivery" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "template" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "status" "delivery_status" NOT NULL,
    "message_id" TEXT,
    "error" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_suppression" (
    "address" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_suppression_pkey" PRIMARY KEY ("address")
);

-- CreateIndex
CREATE UNIQUE INDEX "email_delivery_event_id_key" ON "email_delivery"("event_id");

-- CreateIndex
CREATE INDEX "email_delivery_to_created_at_idx" ON "email_delivery"("to", "created_at");
