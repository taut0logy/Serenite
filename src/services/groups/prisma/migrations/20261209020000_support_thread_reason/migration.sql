-- CreateEnum
CREATE TYPE "thread_reason" AS ENUM ('assessment', 'companion');

-- AlterTable
ALTER TABLE "support_thread" ADD COLUMN "level" INTEGER,
ADD COLUMN "reason" "thread_reason" NOT NULL DEFAULT 'assessment',
ALTER COLUMN "assessment_id" DROP NOT NULL;
