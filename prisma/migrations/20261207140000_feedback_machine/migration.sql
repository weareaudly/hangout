-- Wrapped in one transaction so the old site remains available if the schema change fails.
BEGIN;

CREATE TABLE "feedback_submissions" (
    "id" SERIAL NOT NULL,
    "profile_id" INTEGER NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "work_url" VARCHAR(1000) NOT NULL,
    "brief" VARCHAR(4000) NOT NULL,
    "package_key" VARCHAR(40) NOT NULL DEFAULT 'standard',
    "payment_status" VARCHAR(24) NOT NULL DEFAULT 'awaiting_payment',
    "review_status" VARCHAR(24) NOT NULL DEFAULT 'not_started',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedback_submissions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "feedback_submissions_profile_id_id_idx" ON "feedback_submissions"("profile_id", "id");

COMMIT;
