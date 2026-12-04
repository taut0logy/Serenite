-- CreateEnum
CREATE TYPE "key_mode" AS ENUM ('passphrase', 'managed');

-- AlterTable
ALTER TABLE "wrapped_key" ADD COLUMN     "managed_key" BYTEA,
ADD COLUMN     "managed_key_id" TEXT,
ADD COLUMN     "mode" "key_mode" NOT NULL DEFAULT 'passphrase',
ALTER COLUMN "passphrase_wrapped" DROP NOT NULL,
ALTER COLUMN "recovery_wrapped" DROP NOT NULL,
ALTER COLUMN "salt" DROP NOT NULL;

-- A row holds exactly one mode's fields; Prisma cannot express this.
ALTER TABLE "wrapped_key" ADD CONSTRAINT "wrapped_key_mode_fields" CHECK (
  num_nonnulls("passphrase_wrapped", "recovery_wrapped", "salt") = CASE "mode" WHEN 'passphrase' THEN 3 ELSE 0 END
  AND num_nonnulls("managed_key", "managed_key_id") = CASE "mode" WHEN 'managed' THEN 2 ELSE 0 END
);
