-- Wrapped in one transaction so the old site remains available if the schema change fails.
BEGIN;

-- AlterTable
ALTER TABLE "member_goals" ADD COLUMN     "agreed_by_name" VARCHAR(120);

COMMIT;
