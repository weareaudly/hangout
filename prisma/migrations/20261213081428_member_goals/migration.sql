-- Wrapped in one transaction so the old site remains available if the schema change fails.
BEGIN;

-- CreateTable
CREATE TABLE "member_goals" (
    "id" SERIAL NOT NULL,
    "profile_id" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "member_goals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "member_goals_profile_id_position_key" ON "member_goals"("profile_id", "position");

-- Progress moves in quarters: 0, 25, 50, 75 or 100.
ALTER TABLE "member_goals" ADD CONSTRAINT "member_goals_progress_check" CHECK ("progress" IN (0, 25, 50, 75, 100));
ALTER TABLE "member_goals" ADD CONSTRAINT "member_goals_position_check" CHECK ("position" BETWEEN 1 AND 3);

COMMIT;
