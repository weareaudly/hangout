BEGIN;

ALTER TABLE "feedback_submissions"
  ADD COLUMN "host_profile_ids" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];

COMMIT;
