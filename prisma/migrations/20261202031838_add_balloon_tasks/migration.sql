-- CreateTable
CREATE TABLE "balloon_tasks" (
    "id" TEXT NOT NULL,
    "sequence_number" INTEGER NOT NULL,
    "contest_id" TEXT NOT NULL,
    "solved_question_id" TEXT NOT NULL,
    "delivered" BOOLEAN NOT NULL DEFAULT false,
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "balloon_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "balloon_tasks_solved_question_id_key" ON "balloon_tasks"("solved_question_id");

-- CreateIndex
CREATE INDEX "balloon_tasks_contest_id_created_at_idx" ON "balloon_tasks"("contest_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "balloon_tasks_contest_id_sequence_number_key" ON "balloon_tasks"("contest_id", "sequence_number");

-- AddForeignKey
ALTER TABLE "balloon_tasks" ADD CONSTRAINT "balloon_tasks_contest_id_fkey" FOREIGN KEY ("contest_id") REFERENCES "contests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "balloon_tasks" ADD CONSTRAINT "balloon_tasks_solved_question_id_fkey" FOREIGN KEY ("solved_question_id") REFERENCES "solved_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing solved questions into balloon_tasks
INSERT INTO "balloon_tasks" (
  "id",
  "sequence_number",
  "contest_id",
  "solved_question_id",
  "delivered",
  "created_at",
  "updated_at"
)
SELECT
  'bt_' || sq."id",
  ROW_NUMBER() OVER (PARTITION BY q."contest_id" ORDER BY sq."solved_at" ASC, sq."id" ASC),
  q."contest_id",
  sq."id",
  false,
  sq."solved_at",
  NOW()
FROM "solved_questions" sq
INNER JOIN "questions" q ON q."id" = sq."question_id"
ON CONFLICT ("solved_question_id") DO NOTHING;
