-- CreateEnum
CREATE TYPE "band" AS ENUM ('MINIMAL', 'MILD', 'MODERATE', 'SEVERE');

-- AlterTable
ALTER TABLE "assessment" ALTER COLUMN "overall_severity" TYPE "band" USING "overall_severity"::"band";
