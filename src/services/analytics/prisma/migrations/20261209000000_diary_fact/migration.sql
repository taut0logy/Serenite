-- CreateTable
CREATE TABLE "diary_fact" (
    "pid" TEXT NOT NULL,
    "day" DATE NOT NULL,

    CONSTRAINT "diary_fact_pkey" PRIMARY KEY ("pid","day")
);
