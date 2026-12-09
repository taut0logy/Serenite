CREATE TYPE "crisis_status" AS ENUM ('draft', 'pending', 'active', 'retired', 'cancelled');

CREATE TABLE "crisis_version" (
    "id" UUID NOT NULL,
    "entries" JSONB NOT NULL,
    "status" "crisis_status" NOT NULL DEFAULT 'draft',
    "drafted_by" TEXT NOT NULL,
    "signed_by" TEXT,
    "signed_at" TIMESTAMPTZ,
    "live_at" TIMESTAMPTZ,
    "verified_on" DATE,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crisis_version_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "crisis_version_status_live_at_idx" ON "crisis_version"("status", "live_at");
CREATE UNIQUE INDEX "crisis_version_one_active" ON "crisis_version"((1)) WHERE "status" = 'active';
