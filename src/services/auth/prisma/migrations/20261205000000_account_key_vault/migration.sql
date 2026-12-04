-- AlterTable
ALTER TABLE "user" ADD COLUMN     "date_of_birth" DATE;

-- CreateTable
CREATE TABLE "wrapped_key" (
    "user_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "passphrase_wrapped" TEXT NOT NULL,
    "recovery_wrapped" TEXT NOT NULL,
    "salt" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "wrapped_key_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "wrapped_key" ADD CONSTRAINT "wrapped_key_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

