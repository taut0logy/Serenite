-- CreateTable
CREATE TABLE "user_profile" (
    "user_id" TEXT NOT NULL,
    "assessment_id" TEXT NOT NULL,
    "completed_at" TIMESTAMPTZ NOT NULL,
    "vector" JSONB NOT NULL,
    "band" TEXT NOT NULL,
    "risk_escalated" BOOLEAN NOT NULL,
    "last_escalated_at" TIMESTAMPTZ,
    "version" INTEGER NOT NULL,

    CONSTRAINT "user_profile_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "group_profile" (
    "group_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "seed" JSONB NOT NULL,
    "min_band" TEXT NOT NULL,
    "max_band" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "facilitator_id" TEXT,
    "facilitator_missing_since" TIMESTAMPTZ,
    "reached_floor" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL,

    CONSTRAINT "group_profile_pkey" PRIMARY KEY ("group_id")
);

-- CreateTable
CREATE TABLE "membership" (
    "group_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL,
    "joined_at" TIMESTAMPTZ NOT NULL,
    "version" BIGINT NOT NULL,
    "basis_assessment_id" TEXT,
    "basis_vector" JSONB,
    "basis_band" TEXT,

    CONSTRAINT "membership_pkey" PRIMARY KEY ("group_id","user_id")
);

-- CreateIndex
CREATE INDEX "membership_user_id_idx" ON "membership"("user_id");

