-- CreateTable
CREATE TABLE "assessment" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "sitting_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "parameter_set_id" TEXT NOT NULL,
    "completed_at" TIMESTAMPTZ NOT NULL,
    "thetas" JSONB NOT NULL,
    "phq9_raw" INTEGER NOT NULL,
    "gad7_raw" INTEGER NOT NULL,
    "pcptsd5_raw" INTEGER,
    "phq9_item9" INTEGER NOT NULL,
    "overall_severity" TEXT NOT NULL,
    "risk_flag" BOOLEAN NOT NULL,
    "risk_escalated" BOOLEAN NOT NULL,
    "trauma_exposed" BOOLEAN NOT NULL,
    "priorities" JSONB NOT NULL,
    "quality_flagged" BOOLEAN NOT NULL,
    "responses" TEXT NOT NULL,

    CONSTRAINT "assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_draft" (
    "user_id" TEXT NOT NULL,
    "sitting_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "blob" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "assessment_draft_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "assessment_user_id_risk_escalated_completed_at_idx" ON "assessment"("user_id", "risk_escalated", "completed_at");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_user_id_sitting_id_key" ON "assessment"("user_id", "sitting_id");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_user_id_seq_key" ON "assessment"("user_id", "seq");

