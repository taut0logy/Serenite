-- CreateTable
CREATE TABLE "purged_user" (
    "user_id" TEXT NOT NULL,
    "purged_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purged_user_pkey" PRIMARY KEY ("user_id")
);
