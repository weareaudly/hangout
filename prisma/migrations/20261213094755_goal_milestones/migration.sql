-- Wrapped in one transaction so the old site remains available if the schema change fails.
BEGIN;

-- CreateTable
CREATE TABLE "goal_milestones" (
    "id" SERIAL NOT NULL,
    "goal_id" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "status" VARCHAR(12) NOT NULL DEFAULT 'todo',
    "claimed_at" TIMESTAMP(3),
    "confirmed_at" TIMESTAMP(3),
    "confirmed_by_name" VARCHAR(120),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goal_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "goal_milestones_goal_id_position_idx" ON "goal_milestones"("goal_id", "position");

-- AddForeignKey
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "member_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_status_check" CHECK ("status" IN ('todo', 'claimed', 'done'));
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_position_check" CHECK ("position" BETWEEN 1 AND 5);

COMMIT;
