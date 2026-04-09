/* eslint-disable */
import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class ProfileService {
  constructor(private readonly databaseService: DatabaseService) {}

  async create(createProfileDto: Prisma.ProfileCreateInput) {
    return this.databaseService.profile.create({ data: createProfileDto });
  }

  async findAll() {
    return this.databaseService.profile.findMany({});
  }

  async findOne(id: string) {
    return this.databaseService.profile.findUnique({ where: { id: id } });
  }

  async update(id: string, updateProfileDto: Prisma.ProfileUpdateInput) {
    return this.databaseService.profile.update({
      where: { id: id },
      data: updateProfileDto,
    });
  }

  async remove(id: string) {
    return this.databaseService.profile.delete({ where: { id: id } });
  }

  async getByUserId(userId: string) {
    return this.databaseService.profile.findUnique({
      where: { userId },
      include: {
        user: {
          select: { id: true, username: true, avatar: true },
        },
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
    const existing = await this.databaseService.profile.findUnique({
      where: { userId },
      select: { bestScore: true, bestTime: true },
    });

    const nextBestScore =
      existing?.bestScore == null ? score : Math.max(existing.bestScore, score);
    const nextBestTime =
      durationSeconds == null
        ? existing?.bestTime ?? null
        : existing?.bestTime == null
          ? durationSeconds
          : Math.min(existing.bestTime, durationSeconds);

    return this.databaseService.profile.upsert({
      where: { userId },
      create: {
        user: { connect: { id: userId } },
        totalGames: 1,
        totalWins: won ? 1 : 0,
        bestScore: nextBestScore,
        bestTime: nextBestTime,
      },
      update: {
        totalGames: { increment: 1 },
        totalWins: won ? { increment: 1 } : undefined,
        bestScore: nextBestScore,
        bestTime: nextBestTime,
      },
    });
  }

  async getBffStats(userId: string) {
    const gamePlayers = await this.databaseService.gamePlayer.findMany({
      where: { userId, game: { status: 'FINISHED' as any } },
      include: {
        game: {
          include: {
            players: {
              include: {
                user: { select: { username: true } },
              },
            },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    const totalGames = gamePlayers.length;
    const totalWins = gamePlayers.filter((gp) => gp.isWinner).length;
    const totalScore = gamePlayers.reduce((sum, gp) => sum + (gp.score || 0), 0);
    const averageScore = totalGames > 0 ? totalScore / totalGames : 0;
    const winRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0;

    const easyCount = gamePlayers.filter((gp) => gp.game.difficulty === 'EASY').length;
    const hardCount = gamePlayers.filter((gp) => gp.game.difficulty === 'HARD').length;
    const favoriteDifficulty =
      easyCount === 0 && hardCount === 0
        ? 'N/A'
        : easyCount >= hardCount
          ? 'EASY'
          : 'HARD';

    const scores = gamePlayers.map((gp) => gp.score || 0);
    const currentSlice = scores.slice(0, 3);
    const previousSlice = scores.slice(3, 6);
    const currentAverage =
      currentSlice.length > 0
        ? currentSlice.reduce((s, x) => s + x, 0) / currentSlice.length
        : 0;
    const previousAverage =
      previousSlice.length > 0
        ? previousSlice.reduce((s, x) => s + x, 0) / previousSlice.length
        : 0;
    const changePercent =
      previousAverage > 0
        ? ((currentAverage - previousAverage) / previousAverage) * 100
        : currentAverage > 0
          ? 100
          : 0;
    const trend = changePercent > 0 ? 'up' : changePercent < 0 ? 'down' : 'flat';

    const leaderboard = await this.databaseService.leaderboardEntry.findUnique({
      where: { userId },
      select: { rank: true },
    });
    const totalLeaderboardUsers = await this.databaseService.leaderboardEntry.count();
    const percentile =
      leaderboard?.rank && totalLeaderboardUsers > 0
        ? Math.max(
            0,
            Math.min(
              100,
              ((totalLeaderboardUsers - leaderboard.rank + 1) / totalLeaderboardUsers) *
                100,
            ),
          )
        : 0;

    const recentGames = gamePlayers.slice(0, 3).map((gp) => {
      const opponent = gp.game.players.find((p) => p.userId !== userId);
      const result =
        gp.game.winnerId == null
          ? 'draw'
          : gp.game.winnerId === userId
            ? 'win'
            : 'loss';
      return {
        mode: gp.game.mode,
        difficulty: gp.game.difficulty,
        score: gp.score,
        result,
        date: gp.game.startedAt,
        moves: gp.moves,
        opponent: opponent?.user?.username || null,
      };
    });

    const popularityBase = totalGames > 0 ? totalGames : 1;
    const easyPopularity = (easyCount / popularityBase) * 100;
    const hardPopularity = (hardCount / popularityBase) * 100;

    const MIN_GAMES = 5;
    const chronologicalScores = [...scores].reverse();
    const split = Math.floor(chronologicalScores.length / 2);
    const early = split > 0 ? chronologicalScores.slice(0, split) : [];
    const late = split > 0 ? chronologicalScores.slice(split) : chronologicalScores;
    const earlyAvg =
      early.length > 0 ? early.reduce((s, x) => s + x, 0) / early.length : 0;
    const lateAvg =
      late.length > 0 ? late.reduce((s, x) => s + x, 0) / late.length : 0;
    const rawLearningCurveImprovement =
      earlyAvg > 0 ? ((lateAvg - earlyAvg) / earlyAvg) * 100 : null;
    const learningCurveImprovement =
      totalGames < MIN_GAMES || rawLearningCurveImprovement == null
        ? null
        : Math.max(-80, Math.min(200, rawLearningCurveImprovement));

    return {
      basicStats: {
        winRate: Number(winRate.toFixed(1)),
        averageScore: Number(averageScore.toFixed(2)),
        favoriteDifficulty,
        totalGames,
        totalWins,
      },
      ratingProgress: {
        trend,
        changePercent: Number(changePercent.toFixed(1)),
        currentAverage: Number(currentAverage.toFixed(2)),
        previousAverage: Number(previousAverage.toFixed(2)),
      },
      percentileRank: {
        text:
          percentile >= 90
            ? 'Top performer'
            : percentile >= 60
              ? 'Above average'
              : percentile > 0
                ? 'Keep climbing'
                : 'No rank yet',
        percentile: Number(percentile.toFixed(1)),
      },
      recentGames,
      globalAnalytics: {
        cardsPopularity: {
          easy: Number(easyPopularity.toFixed(1)),
          hard: Number(hardPopularity.toFixed(1)),
        },
        learningCurve: {
          improvementPercent:
            learningCurveImprovement == null
              ? null
              : Number(learningCurveImprovement.toFixed(1)),
        },
      },
    };
  }
}
