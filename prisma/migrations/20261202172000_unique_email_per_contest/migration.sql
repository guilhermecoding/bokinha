-- DropIndex
DROP INDEX "users_email_key";

-- CreateIndex
CREATE UNIQUE INDEX "users_email_contest_id_key" ON "users"("email", "contest_id");
