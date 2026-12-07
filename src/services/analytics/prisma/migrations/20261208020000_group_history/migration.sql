ALTER TABLE "group_dim" ADD COLUMN "first_day" DATE NOT NULL DEFAULT CURRENT_DATE,
ADD COLUMN "closed_day" DATE;
ALTER TABLE "group_dim" ALTER COLUMN "first_day" DROP DEFAULT;
UPDATE "group_dim" SET "closed_day" = CURRENT_DATE WHERE "status" <> 'active';
