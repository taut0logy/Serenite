CREATE TYPE "left_reason" AS ENUM ('left', 'rematched', 'group_archived', 'deleted');

CREATE TABLE "membership" (
    "id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "joined_at" TIMESTAMPTZ NOT NULL,
    "left_at" TIMESTAMPTZ,
    "left_reason" "left_reason",

    CONSTRAINT "membership_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "membership_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "support_group"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "membership_active_pair" ON "membership"("group_id", "user_id") WHERE "left_at" IS NULL;
CREATE INDEX "membership_active_user" ON "membership"("user_id") WHERE "left_at" IS NULL;
