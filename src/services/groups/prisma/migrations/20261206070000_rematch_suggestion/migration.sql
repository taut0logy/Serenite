CREATE TYPE "suggestion_status" AS ENUM ('pending', 'accepted', 'dismissed', 'withdrawn');

CREATE TABLE "rematch_suggestion" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "current_group_id" UUID NOT NULL,
    "trigger" TEXT NOT NULL,
    "alternatives" JSONB NOT NULL,
    "domains" JSONB NOT NULL,
    "status" "suggestion_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ NOT NULL,
    "resolved_at" TIMESTAMPTZ,

    CONSTRAINT "rematch_suggestion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "rematch_suggestion_pending_user" ON "rematch_suggestion"("user_id") WHERE "status" = 'pending';
