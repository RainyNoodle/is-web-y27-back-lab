import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class LeaderboardentriesService {
  constructor(private readonly databaseService: DatabaseService) {}
  create(createLeaderboardentryDto: Prisma.LeaderboardEntryCreateInput) {
    return this.databaseService.leaderboardEntry.create({
      data: createLeaderboardentryDto,
    });
  }

  findAll() {
    return this.databaseService.leaderboardEntry.findMany({});
  }

  findOne(id: string) {
    return this.databaseService.leaderboardEntry.findUnique({
      where: { id: id },
    });
  }

  update(
    id: string,
    updateLeaderboardentryDto: Prisma.LeaderboardEntryUpdateInput,
  ) {
    return this.databaseService.leaderboardEntry.update({
      where: { id: id },
      data: updateLeaderboardentryDto,
    });
  }

  remove(id: string) {
    return this.databaseService.leaderboardEntry.delete({ where: { id: id } });
  }

  findTop(limit = 10) {
    return this.databaseService.leaderboardEntry.findMany({
      take: limit,
      orderBy: [
        { totalScore: 'desc' },
        { gamesWon: 'desc' },
        { bestTime: 'asc' },
        { updatedAt: 'asc' },
      ],
      include: {
        user: { select: { id: true, username: true, avatar: true } },
      },
    });
  }

  async recordGameResult(params: {
    userId: string;
    score: number;
    won: boolean;
    durationSeconds: number | null;
  }) {
    const { userId, score, won, durationSeconds } = params;
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.databaseService.$transaction(async (tx) => {
          const existing = await tx.leaderboardEntry.findUnique({
            where: { userId },
            select: { bestScore: true, bestTime: true },
          });

          const nextBestScore =
            existing?.bestScore == null
              ? score
              : Math.max(existing.bestScore, score);
          const nextBestTime =
            durationSeconds == null
              ? (existing?.bestTime ?? null)
              : existing?.bestTime == null
                ? durationSeconds
                : Math.min(existing.bestTime, durationSeconds);

          await tx.leaderboardEntry.upsert({
            where: { userId },
            create: {
              user: { connect: { id: userId } },
              totalScore: score,
              gamesPlayed: 1,
              gamesWon: won ? 1 : 0,
              bestScore: nextBestScore,
              bestTime: nextBestTime,
            },
            update: {
              totalScore: { increment: score },
              gamesPlayed: { increment: 1 },
              gamesWon: won ? { increment: 1 } : undefined,
              bestScore: nextBestScore,
              bestTime: nextBestTime,
            },
          });

          const entries = await tx.leaderboardEntry.findMany({
            select: { id: true },
            orderBy: [
              { totalScore: 'desc' },
              { gamesWon: 'desc' },
              { bestTime: 'asc' },
              { updatedAt: 'asc' },
            ],
          });

          for (const [index, entry] of entries.entries()) {
            await tx.leaderboardEntry.update({
              where: { id: entry.id },
              data: { rank: index + 1 },
            });
          }
        });
        break;
      } catch (error: any) {
        const message = String(error?.message || '');
        const isDeadlock =
          error?.code === 'P2034' ||
          message.includes('40P01') ||
          message.toLowerCase().includes('deadlock');
        if (!isDeadlock || attempt === maxAttempts) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }

    return this.databaseService.leaderboardEntry.findUnique({
      where: { userId },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
      },
    });
  }
}
