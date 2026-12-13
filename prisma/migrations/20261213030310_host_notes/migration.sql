-- Wrapped in one transaction so the old site remains available if the schema change fails.
BEGIN;

-- CreateTable
CREATE TABLE "host_notes" (
    "id" SERIAL NOT NULL,
    "author_profile_id" INTEGER NOT NULL,
    "author_name" VARCHAR(120) NOT NULL,
    "author_avatar" VARCHAR(1000),
    "author_slug" VARCHAR(200),
    "recipient_profile_id" INTEGER,
    "recipient_name" VARCHAR(120),
    "message" VARCHAR(500) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "host_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "host_notes_recipient_profile_id_id_idx" ON "host_notes"("recipient_profile_id", "id");

COMMIT;
