-- AlterTable
ALTER TABLE "occurrence" ADD COLUMN     "live_at" TIMESTAMPTZ,
ADD COLUMN     "ended_at" TIMESTAMPTZ,
ADD COLUMN     "end_reason" TEXT;

-- CreateTable
CREATE TABLE "attendance_view" (
    "attendance_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "occurrence_id" UUID NOT NULL,
    "joined_at" TIMESTAMPTZ NOT NULL,
    "left_at" TIMESTAMPTZ,

    CONSTRAINT "attendance_view_pkey" PRIMARY KEY ("attendance_id")
);

-- CreateIndex
CREATE INDEX "attendance_view_user_id_open_idx" ON "attendance_view"("user_id") WHERE "left_at" IS NULL;
