CREATE TABLE "revocation" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "group_id" TEXT,
    "reason" "left_reason" NOT NULL,
    "revoked_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "revocation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "revocation_user_id_idx" ON "revocation"("user_id");
