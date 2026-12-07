-- CreateTable
CREATE TABLE "research_consent" (
    "user_id" TEXT NOT NULL,
    "consented" BOOLEAN NOT NULL,
    "version" INTEGER NOT NULL,
    "changed_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "research_consent_pkey" PRIMARY KEY ("user_id")
);
