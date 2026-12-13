-- Wrapped in one transaction so the old site remains available if the schema change fails.
BEGIN;

-- AlterTable
ALTER TABLE "feedback_submissions" ADD COLUMN     "opened_at" TIMESTAMP(3);

COMMIT;
