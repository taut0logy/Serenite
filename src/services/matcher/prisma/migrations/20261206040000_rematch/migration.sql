CREATE TABLE "purged_user" (
    "user_id" TEXT NOT NULL,
    "purged_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purged_user_pkey" PRIMARY KEY ("user_id")
);

CREATE TYPE "rematch_status" AS ENUM ('open', 'accepted', 'dismissed', 'withdrawn');

CREATE TABLE "rematch_proposal" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "current_group_id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "status" "rematch_status" NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMPTZ NOT NULL,
    "resolved_at" TIMESTAMPTZ,

    CONSTRAINT "rematch_proposal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "rematch_proposal_user_id_idx" ON "rematch_proposal"("user_id");
CREATE UNIQUE INDEX "rematch_proposal_open_user" ON "rematch_proposal"("user_id") WHERE "status" = 'open';

CREATE TABLE "rematch_cooldown" (
    "user_id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "until" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "rematch_cooldown_pkey" PRIMARY KEY ("user_id", "trigger")
);
