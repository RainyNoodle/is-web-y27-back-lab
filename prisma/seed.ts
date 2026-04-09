import { PrismaClient, Difficulty, Mode, GameStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

function sampleCardsState(difficulty: Difficulty) {
  const imagesEasy = [
    '/part1/bear2026.jpg',
    '/part1/cat1.jpg',
    '/part1/cat_2.jpg',
    '/part1/cat_okak.jpg',
    '/part1/fish.jpg',
    '/part1/werewolf.jpg',
  ];
  const imagesHardExtra = [
    '/part2/child.jpg',
    '/part2/malevich.png',
    '/part2/hariton.png',
    '/part2/monke.jpg',
    '/part2/nerd.png',
    '/part2/kat.png',
  ];

  const base = difficulty === 'HARD' ? [...imagesEasy, ...imagesHardExtra] : imagesEasy;
  const pairs = [...base, ...base];

  // deterministic shuffle so seed is stable across runs
  const shuffled = pairs
    .map((v, i) => ({ v, k: (i * 9301 + 49297) % 233280 }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.v);

  return shuffled.map((img, idx) => ({
    id: idx,
    image: img,
    flipped: false,
    matched: true, // for sample finished game
  }));
}

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);

  const users = await Promise.all(
    [
      { username: 'alice', avatar: 'https://i.pravatar.cc/150?img=1' },
      { username: 'bob', avatar: 'https://i.pravatar.cc/150?img=2' },
      { username: 'carol', avatar: 'https://i.pravatar.cc/150?img=3' },
      { username: 'dave', avatar: 'https://i.pravatar.cc/150?img=4' },
    ].map((u) =>
      prisma.user.upsert({
        where: { username: u.username },
        update: { avatar: u.avatar },
        create: {
          username: u.username,
          password: passwordHash,
          avatar: u.avatar,
        },
      }),
    ),
  );

  // Profiles + leaderboard
  for (const u of users) {
    await prisma.profile.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        userId: u.id,
        bio: `Hi, I'm ${u.username}.`,
        totalGames: 0,
        totalWins: 0,
      },
    });

    await prisma.leaderboardEntry.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        userId: u.id,
        totalScore: 0,
        gamesPlayed: 0,
        gamesWon: 0,
      },
    });
  }

  // Sample finished online game between alice and bob
  const alice = users[0];
  const bob = users[1];
  const roomCode = 'SEED01';

  // If a previous seed game exists with this roomCode, reuse it.
  const existingGame = await prisma.game.findUnique({ where: { roomCode } });
  const cardsState = sampleCardsState('EASY');

  const game =
    existingGame ??
    (await prisma.game.create({
      data: {
        mode: Mode.ONLINE_MULTI,
        roomCode,
        status: GameStatus.FINISHED,
        difficulty: Difficulty.EASY,
        cardsCount: 12,
        cardsState: cardsState as any,
        currentTurn: alice.id,
        winnerId: alice.id,
        endedAt: new Date(),
      },
    }));

  const gp1 = await prisma.gamePlayer.upsert({
    where: { gameId_userId: { gameId: game.id, userId: alice.id } },
    update: {
      playerNumber: 1,
      score: 4,
      matches: 4,
      moves: 8,
      isWinner: true,
      isReady: true,
    },
    create: {
      gameId: game.id,
      userId: alice.id,
      playerNumber: 1,
      score: 4,
      matches: 4,
      moves: 8,
      isWinner: true,
      isReady: true,
    },
  });

  const gp2 = await prisma.gamePlayer.upsert({
    where: { gameId_userId: { gameId: game.id, userId: bob.id } },
    update: {
      playerNumber: 2,
      score: 2,
      matches: 2,
      moves: 8,
      isWinner: false,
      isReady: true,
    },
    create: {
      gameId: game.id,
      userId: bob.id,
      playerNumber: 2,
      score: 2,
      matches: 2,
      moves: 8,
      isWinner: false,
      isReady: true,
    },
  });

  // Seed a few moves if none exist yet (audit trail demo)
  const existingMoves = await prisma.gameMove.count({ where: { gameId: game.id } });
  if (existingMoves === 0) {
    await prisma.gameMove.createMany({
      data: [
        {
          gameId: game.id,
          playerId: gp1.id,
          moveNumber: 1,
          cardIndex1: 0,
          cardIndex2: 6,
          isMatch: true,
        },
        {
          gameId: game.id,
          playerId: gp2.id,
          moveNumber: 2,
          cardIndex1: 1,
          cardIndex2: 7,
          isMatch: true,
        },
        {
          gameId: game.id,
          playerId: gp1.id,
          moveNumber: 3,
          cardIndex1: 2,
          cardIndex2: 8,
          isMatch: true,
        },
        {
          gameId: game.id,
          playerId: gp1.id,
          moveNumber: 4,
          cardIndex1: 3,
          cardIndex2: 9,
          isMatch: true,
        },
        {
          gameId: game.id,
          playerId: gp2.id,
          moveNumber: 5,
          cardIndex1: 4,
          cardIndex2: 10,
          isMatch: true,
        },
        {
          gameId: game.id,
          playerId: gp1.id,
          moveNumber: 6,
          cardIndex1: 5,
          cardIndex2: 11,
          isMatch: true,
        },
      ],
      skipDuplicates: true,
    });
  }

  // Update profile/leaderboard counters for the sample game
  await prisma.profile.updateMany({
    where: { userId: { in: [alice.id, bob.id] } },
    data: { totalGames: { increment: 1 } },
  });
  await prisma.profile.update({
    where: { userId: alice.id },
    data: { totalWins: { increment: 1 } },
  });
  await prisma.leaderboardEntry.update({
    where: { userId: alice.id },
    data: { gamesPlayed: { increment: 1 }, gamesWon: { increment: 1 }, totalScore: { increment: 4 } },
  });
  await prisma.leaderboardEntry.update({
    where: { userId: bob.id },
    data: { gamesPlayed: { increment: 1 }, totalScore: { increment: 2 } },
  });

  // eslint-disable-next-line no-console
  console.log('Seed completed:', {
    users: users.map((u) => ({ id: u.id, username: u.username })),
    sampleRoomCode: roomCode,
  });
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

