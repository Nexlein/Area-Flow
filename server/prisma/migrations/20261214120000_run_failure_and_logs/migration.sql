-- Keeps why a run failed as the engine's code, node and message, and each step's log lines (#114).
-- AlterTable
ALTER TABLE "Run" DROP COLUMN "error",
ADD COLUMN     "failure" JSONB;

-- AlterTable
ALTER TABLE "RunStep" ADD COLUMN     "logs" TEXT[] DEFAULT ARRAY[]::TEXT[];
