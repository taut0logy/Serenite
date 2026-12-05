-- CreateTable
CREATE TABLE "calibration_consent" (
    "user_id" TEXT NOT NULL,
    "consented" BOOLEAN NOT NULL,
    "version" INTEGER NOT NULL,
    "changed_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "calibration_consent_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "calibration_response" (
    "respondent_key" UUID NOT NULL,
    "item_id" TEXT NOT NULL,
    "value" SMALLINT NOT NULL,
    "position" SMALLINT NOT NULL,
    "response_time_ms" INTEGER,
    "parameter_set_id" TEXT NOT NULL,
    "contributed_on" DATE NOT NULL,

    CONSTRAINT "calibration_response_pkey" PRIMARY KEY ("respondent_key","item_id")
);
