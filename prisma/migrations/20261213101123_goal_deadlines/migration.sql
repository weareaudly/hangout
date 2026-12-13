-- Wrapped in one transaction so the old site remains available if the schema change fails.
BEGIN;

-- AlterTable
ALTER TABLE "member_goals" ADD COLUMN     "agreed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "due_date" DATE;

-- Goals that already exist were agreed when they were created.
UPDATE "member_goals" SET "agreed_at" = "created_at";

COMMIT;
