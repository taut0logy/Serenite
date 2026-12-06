-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "end_reason" AS ENUM ('facilitator', 'time_up');

-- CreateEnum
CREATE TYPE "attendance_role" AS ENUM ('facilitator', 'participant');

-- CreateEnum
CREATE TYPE "left_reason" AS ENUM ('left', 'disconnected', 'removed', 'paused', 'membership_ended', 'account_deleted', 'replaced', 'meeting_ended', 'time_up', 'facilitator_absent', 'media_failed', 'restart');

-- CreateTable
CREATE TABLE "meeting" (
    "occurrence_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "hosted" BOOLEAN NOT NULL,
    "started_at" TIMESTAMPTZ,
    "ended_at" TIMESTAMPTZ,
    "end_reason" "end_reason",
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "meeting_pkey" PRIMARY KEY ("occurrence_id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "id" UUID NOT NULL,
    "occurrence_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "attendance_role" NOT NULL,
    "joined_at" TIMESTAMPTZ NOT NULL,
    "left_at" TIMESTAMPTZ,
    "left_reason" "left_reason",

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "used_join_token" (
    "jti" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "used_join_token_pkey" PRIMARY KEY ("jti")
);

-- CreateIndex
CREATE INDEX "attendance_occurrence_id_user_id_joined_at_idx" ON "attendance"("occurrence_id", "user_id", "joined_at");

-- CreateIndex
CREATE INDEX "used_join_token_expires_at_idx" ON "used_join_token"("expires_at");

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "meeting"("occurrence_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- CreateIndex
CREATE INDEX "attendance_user_id_open_idx" ON "attendance"("user_id") WHERE "left_at" IS NULL;
