-- CreateTable
CREATE TABLE "altcha_challenge" (
    "id" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "altcha_challenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "altcha_challenge_expires_at_idx" ON "altcha_challenge"("expires_at");
