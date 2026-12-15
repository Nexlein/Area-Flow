-- Each confirmation link carries the password hash it confirms, so registering an unconfirmed email again no longer replaces the password of links already sent.
-- Links sent before this migration have no hash to confirm: they are deleted, and their owners register again.
DELETE FROM "EmailConfirmation";

-- AlterTable
ALTER TABLE "EmailConfirmation" ADD COLUMN "passwordHash" TEXT NOT NULL;
