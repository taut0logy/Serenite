-- CreateEnum
CREATE TYPE "occurrence_status" AS ENUM ('scheduled', 'cancelled', 'held', 'ended');

-- CreateTable
CREATE TABLE "member" (
    "pid" TEXT NOT NULL,
    "signup_day" DATE NOT NULL,

    CONSTRAINT "member_pkey" PRIMARY KEY ("pid")
);

-- CreateTable
CREATE TABLE "consent" (
    "pid" TEXT NOT NULL,
    "consented" BOOLEAN NOT NULL,
    "version" INTEGER NOT NULL,

    CONSTRAINT "consent_pkey" PRIMARY KEY ("pid")
);

-- CreateTable
CREATE TABLE "assessment_fact" (
    "a_key" TEXT NOT NULL,
    "pid" TEXT NOT NULL,
    "completed_day" DATE NOT NULL,
    "band" TEXT NOT NULL,
    "due_day" DATE NOT NULL,

    CONSTRAINT "assessment_fact_pkey" PRIMARY KEY ("a_key")
);

-- CreateTable
CREATE TABLE "membership_fact" (
    "pid" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "joined_day" DATE NOT NULL,
    "left_day" DATE,
    "left_reason" TEXT,
    "placement" TEXT NOT NULL DEFAULT 'unknown',
    "policy_version" TEXT NOT NULL DEFAULT 'unknown',
    "version" BIGINT NOT NULL,

    CONSTRAINT "membership_fact_pkey" PRIMARY KEY ("pid","group_id","joined_day")
);

-- CreateTable
CREATE TABLE "group_dim" (
    "group_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "version" BIGINT NOT NULL,

    CONSTRAINT "group_dim_pkey" PRIMARY KEY ("group_id")
);

-- CreateTable
CREATE TABLE "occurrence_dim" (
    "occurrence_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "status" "occurrence_status" NOT NULL,
    "started_at" TIMESTAMPTZ,
    "ended_at" TIMESTAMPTZ,
    "version" BIGINT NOT NULL,

    CONSTRAINT "occurrence_dim_pkey" PRIMARY KEY ("occurrence_id")
);

-- CreateTable
CREATE TABLE "attendance_fact" (
    "pid" TEXT NOT NULL,
    "occurrence_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "day" DATE NOT NULL,

    CONSTRAINT "attendance_fact_pkey" PRIMARY KEY ("pid","occurrence_id")
);

-- CreateTable
CREATE TABLE "rematch_fact" (
    "p_key" TEXT NOT NULL,
    "pid" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "day" DATE NOT NULL,

    CONSTRAINT "rematch_fact_pkey" PRIMARY KEY ("p_key")
);

-- CreateTable
CREATE TABLE "purged_user" (
    "pid" TEXT NOT NULL,

    CONSTRAINT "purged_user_pkey" PRIMARY KEY ("pid")
);

-- CreateTable
CREATE TABLE "daily_metric" (
    "day" DATE NOT NULL,
    "metric" TEXT NOT NULL,
    "dim" TEXT NOT NULL DEFAULT '',
    "value" BIGINT NOT NULL,

    CONSTRAINT "daily_metric_pkey" PRIMARY KEY ("day","metric","dim")
);

-- CreateTable
CREATE TABLE "export_log" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMPTZ NOT NULL,
    "from_day" DATE NOT NULL,
    "to_day" DATE NOT NULL,
    "members" INTEGER NOT NULL,

    CONSTRAINT "export_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "assessment_fact_pid_idx" ON "assessment_fact"("pid");

-- CreateIndex
CREATE INDEX "membership_fact_group_id_idx" ON "membership_fact"("group_id");

-- CreateIndex
CREATE INDEX "occurrence_dim_group_id_idx" ON "occurrence_dim"("group_id");

-- CreateIndex
CREATE INDEX "rematch_fact_pid_idx" ON "rematch_fact"("pid");
