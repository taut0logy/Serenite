-- CreateEnum
CREATE TYPE "occurrence_status" AS ENUM ('scheduled', 'cancelled');

-- CreateTable
CREATE TABLE "occurrence" (
    "id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "rule_version" INTEGER NOT NULL,
    "slot_at" TIMESTAMPTZ NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "status" "occurrence_status" NOT NULL DEFAULT 'scheduled',
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "occurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "join_token" (
    "jti" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "occurrence_id" UUID NOT NULL,
    "issued_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "join_token_pkey" PRIMARY KEY ("jti")
);

-- CreateIndex
CREATE INDEX "occurrence_group_id_starts_at_idx" ON "occurrence"("group_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "occurrence_group_id_rule_version_slot_at_key" ON "occurrence"("group_id", "rule_version", "slot_at");

-- CreateIndex
CREATE INDEX "join_token_user_id_issued_at_idx" ON "join_token"("user_id", "issued_at");

-- AddForeignKey
ALTER TABLE "occurrence" ADD CONSTRAINT "occurrence_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "support_group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "join_token" ADD CONSTRAINT "join_token_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "occurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
