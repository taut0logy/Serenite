-- CreateEnum
CREATE TYPE "member_role" AS ENUM ('member', 'facilitator');

-- CreateEnum
CREATE TYPE "support_status" AS ENUM ('open', 'claimed', 'closed');

-- CreateEnum
CREATE TYPE "task_channel" AS ENUM ('email', 'push');

-- CreateEnum
CREATE TYPE "task_status" AS ENUM ('pending', 'sent', 'failed', 'expired');

-- CreateEnum
CREATE TYPE "device_kind" AS ENUM ('webpush');

-- CreateTable
CREATE TABLE "recipient" (
    "user_id" TEXT NOT NULL,
    "email" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL DEFAULT '',
    "roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" BIGINT NOT NULL DEFAULT 0,
    "roles_version" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "recipient_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "group_state" (
    "group_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "version" BIGINT NOT NULL,

    CONSTRAINT "group_state_pkey" PRIMARY KEY ("group_id")
);

-- CreateTable
CREATE TABLE "group_member" (
    "group_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "member_role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" BIGINT NOT NULL,

    CONSTRAINT "group_member_pkey" PRIMARY KEY ("group_id","user_id","role")
);

-- CreateTable
CREATE TABLE "support_state" (
    "member_id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "status" "support_status" NOT NULL,
    "holder_id" TEXT,
    "version" BIGINT NOT NULL,

    CONSTRAINT "support_state_pkey" PRIMARY KEY ("member_id")
);

-- CreateTable
CREATE TABLE "preference" (
    "user_id" TEXT NOT NULL,
    "categories" JSONB NOT NULL,
    "quiet_start" TEXT,
    "quiet_end" TEXT,
    "time_zone" TEXT NOT NULL DEFAULT 'UTC',
    "locale" TEXT NOT NULL DEFAULT 'en',
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "preference_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "ref" JSONB NOT NULL,
    "dedupe_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read_at" TIMESTAMPTZ,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_task" (
    "id" UUID NOT NULL,
    "notification_id" UUID NOT NULL,
    "channel" "task_channel" NOT NULL,
    "device_id" UUID,
    "status" "task_status" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ,
    "error_code" TEXT,

    CONSTRAINT "delivery_task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_device" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" "device_kind" NOT NULL DEFAULT 'webpush',
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_success_at" TIMESTAMPTZ,

    CONSTRAINT "push_device_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purged_user" (
    "user_id" TEXT NOT NULL,

    CONSTRAINT "purged_user_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "group_member_user_id_idx" ON "group_member"("user_id");

-- CreateIndex
CREATE INDEX "support_state_thread_id_idx" ON "support_state"("thread_id");

-- CreateIndex
CREATE INDEX "notification_user_id_created_at_idx" ON "notification"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "notification_user_id_dedupe_key_key" ON "notification"("user_id", "dedupe_key");

-- CreateIndex
CREATE INDEX "delivery_task_status_next_at_idx" ON "delivery_task"("status", "next_at");

-- CreateIndex
CREATE UNIQUE INDEX "push_device_endpoint_key" ON "push_device"("endpoint");

-- CreateIndex
CREATE INDEX "push_device_user_id_idx" ON "push_device"("user_id");

-- AddForeignKey
ALTER TABLE "delivery_task" ADD CONSTRAINT "delivery_task_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notification"("id") ON DELETE CASCADE ON UPDATE CASCADE;
