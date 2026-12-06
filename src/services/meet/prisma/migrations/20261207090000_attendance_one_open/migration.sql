DROP INDEX "attendance_user_id_open_idx";
CREATE UNIQUE INDEX "attendance_user_id_open_idx" ON "attendance"("user_id") WHERE "left_at" IS NULL;
