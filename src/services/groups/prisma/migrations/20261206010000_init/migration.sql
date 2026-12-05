-- CreateEnum
CREATE TYPE "band" AS ENUM ('MINIMAL', 'MILD', 'MODERATE', 'SEVERE');

-- CreateEnum
CREATE TYPE "group_status" AS ENUM ('active', 'archived');

-- CreateTable
CREATE TABLE "user_directory" (
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_version" BIGINT NOT NULL,
    "roles" TEXT[],
    "roles_version" BIGINT NOT NULL,

    CONSTRAINT "user_directory_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "support_group" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "tags" TEXT[],
    "seed" JSONB NOT NULL,
    "min_band" "band" NOT NULL,
    "max_band" "band" NOT NULL,
    "capacity" INTEGER NOT NULL,
    "facilitator_id" TEXT,
    "facilitator_missing_since" TIMESTAMPTZ,
    "status" "group_status" NOT NULL DEFAULT 'active',
    "schedule" JSONB,
    "rule_version" INTEGER NOT NULL DEFAULT 0,
    "effective_from" TIMESTAMPTZ,
    "version" INTEGER NOT NULL,
    "reached_floor" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "support_group_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "support_group_status_name_id_idx" ON "support_group"("status", "name", "id");

-- CreateIndex
CREATE INDEX "support_group_facilitator_id_idx" ON "support_group"("facilitator_id");

