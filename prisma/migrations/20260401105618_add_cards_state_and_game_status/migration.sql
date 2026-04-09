/*
  Warnings:

  - The values [OFFLINE_MULTI] on the enum `Mode` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `attempts` on the `game_players` table. All the data in the column will be lost.
  - You are about to drop the column `timeSpent` on the `game_players` table. All the data in the column will be lost.
  - The `status` column on the `games` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - You are about to drop the column `averageAttempts` on the `leaderboard_entries` table. All the data in the column will be lost.
  - You are about to drop the column `averageTime` on the `leaderboard_entries` table. All the data in the column will be lost.
  - You are about to drop the column `bestGameScore` on the `leaderboard_entries` table. All the data in the column will be lost.
  - You are about to drop the column `lastPlayedAt` on the `leaderboard_entries` table. All the data in the column will be lost.
  - You are about to drop the column `winRate` on the `leaderboard_entries` table. All the data in the column will be lost.
  - You are about to drop the `player_moves` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[roomCode]` on the table `games` will be added. If there are existing duplicate values, this will fail.
  - Made the column `playerId` on table `game_moves` required. This step will fail if there are existing NULL values in that column.
  - Added the required column `updatedAt` to the `games` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "GameStatus" AS ENUM ('WAITING', 'STARTING', 'ACTIVE', 'PAUSED', 'FINISHED', 'ABANDONED');

-- AlterEnum
BEGIN;
CREATE TYPE "Mode_new" AS ENUM ('SINGLE', 'LOCAL_MULTI', 'ONLINE_MULTI');
ALTER TABLE "games" ALTER COLUMN "mode" TYPE "Mode_new" USING ("mode"::text::"Mode_new");
ALTER TYPE "Mode" RENAME TO "Mode_old";
ALTER TYPE "Mode_new" RENAME TO "Mode";
DROP TYPE "public"."Mode_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "game_moves" DROP CONSTRAINT "game_moves_playerId_fkey";

-- DropForeignKey
ALTER TABLE "player_moves" DROP CONSTRAINT "player_moves_gamePlayerId_fkey";

-- DropIndex
DROP INDEX "leaderboard_entries_bestGameScore_idx";

-- AlterTable
ALTER TABLE "game_moves" ALTER COLUMN "playerId" SET NOT NULL,
ALTER COLUMN "cardIndex2" DROP NOT NULL,
ALTER COLUMN "isMatch" DROP NOT NULL,
ALTER COLUMN "isMatch" SET DEFAULT false;

-- AlterTable
ALTER TABLE "game_players" DROP COLUMN "attempts",
DROP COLUMN "timeSpent",
ADD COLUMN     "leftAt" TIMESTAMP(3),
ADD COLUMN     "moves" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "games" ADD COLUMN     "cardsState" JSONB,
ADD COLUMN     "currentTurn" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "winnerId" TEXT,
DROP COLUMN "status",
ADD COLUMN     "status" "GameStatus" NOT NULL DEFAULT 'WAITING';

-- AlterTable
ALTER TABLE "leaderboard_entries" DROP COLUMN "averageAttempts",
DROP COLUMN "averageTime",
DROP COLUMN "bestGameScore",
DROP COLUMN "lastPlayedAt",
DROP COLUMN "winRate",
ADD COLUMN     "bestScore" INTEGER,
ADD COLUMN     "bestTime" INTEGER;

-- DropTable
DROP TABLE "player_moves";

-- CreateIndex
CREATE INDEX "game_moves_playerId_idx" ON "game_moves"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "games_roomCode_key" ON "games"("roomCode");

-- CreateIndex
CREATE INDEX "games_status_idx" ON "games"("status");

-- CreateIndex
CREATE INDEX "leaderboard_entries_gamesWon_idx" ON "leaderboard_entries"("gamesWon");

-- AddForeignKey
ALTER TABLE "game_moves" ADD CONSTRAINT "game_moves_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "game_players"("id") ON DELETE CASCADE ON UPDATE CASCADE;
