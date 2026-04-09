/* eslint-disable */
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { UsersService } from '../users/users.service';
import { GamesService } from '../games/games.service';
import { GameplayersService } from '../gameplayers/gameplayers.service';
import { GamemovesService } from '../gamemoves/gamemoves.service';
import { ProfileService } from '../profile/profile.service';
import { LeaderboardentriesService } from '../leaderboardentries/leaderboardentries.service';
import { FROM_CLIENT_MESSAGES, FROM_SERVER_MESSAGES } from '../events/messages';
import type {
  ClientCreateGame,
  ClientJoinGame,
  ClientMakeMove,
  ClientPlayerReady,
  ClientRejoinGame,
  GameState,
  ServerCreatedGame,
  ServerError,
  ServerGameEnd,
  ServerGameStart,
  ServerGameUpdated,
  ServerJoinedGame,
} from '../events/payloads';

@WebSocketGateway({
  cors: {
    origin: [
      'http://localhost:5173',
      'https://rainynoodle.github.io',
      'https://rainynoodle.github.io/memoryCardGameMulti',
      'https://rainynoodle.github.io/memoryCardGameMulti/dist',
    ],
    credentials: true,
  },
})
@Injectable()
export class GatewayGateway implements OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(GatewayGateway.name);

  private games: Map<string, InternalGameState> = new Map();
  private socketMeta: Map<string, { userId?: string; roomCode?: string }> =
    new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly usersService: UsersService,
    private readonly gamesService: GamesService,
    private readonly gameplayersService: GameplayersService,
    private readonly gamemovesService: GamemovesService,
    private readonly profileService: ProfileService,
    private readonly leaderboardentriesService: LeaderboardentriesService,
  ) {}

  onModuleInit() {
    this.cleanupInterval = setInterval(() => {
      void this.cleanupWaitingGames();
    }, 30_000);

    this.server.on(FROM_CLIENT_MESSAGES.CONNECTION, (socket: Socket) => {
      // this.logger.log(`Socket connected: ${socket.id}`);
      this.socketMeta.set(socket.id, {});
      socket.on(
        'disconnect',
        (reason) => void this.handleDisconnect(socket, reason),
      );
    });
  }

  onModuleDestroy() {
    if (this.cleanupInterval) clearInterval(this.cleanupInterval);
    for (const game of this.games.values()) {
      if (game.pendingFlipbackTimeout)
        clearTimeout(game.pendingFlipbackTimeout);
      for (const t of game.pendingAbandonTimeoutByUserId.values())
        clearTimeout(t);
    }
  }

  @SubscribeMessage(FROM_CLIENT_MESSAGES.NEW_MESSAGE) //DO NOT TAMPER
  onMessage(@MessageBody() body: any) {
    this.server.emit(FROM_SERVER_MESSAGES.ON_MESSAGE, {
      msg: FROM_CLIENT_MESSAGES.NEW_MESSAGE,
      content: body,
    });
  }

  @SubscribeMessage(FROM_CLIENT_MESSAGES.CREATE_GAME)
  async createGame(
    @MessageBody() body: ClientCreateGame,
    @ConnectedSocket() socket: Socket,
  ) {
    try {
      const userId = body?.userId?.trim();
      if (!userId)
        return this.emitError(socket, {
          code: 'BAD_REQUEST',
          message: 'Missing userId',
        });

      // this.logger.log(`CREATE_GAME userId=${userId} difficulty=${body?.difficulty}`);
      await this.ensureGuestUser(userId);

      const difficulty = body?.difficulty === 'HARD' ? 'HARD' : 'EASY';
      const cardsState = generateCardsState(difficulty);
      const cardsCount = cardsState.length;
      const roomCode = await this.generateUniqueRoomCode();

      const dbGame = await this.gamesService.create({
        mode: 'ONLINE_MULTI' as any,
        roomCode,
        status: 'WAITING' as any,
        difficulty: difficulty as any,
        cardsCount,
        cardsState: cardsState as any,
        currentTurn: userId,
        maxPlayers: 2,
      } as any);

      await this.gameplayersService.create({
        game: { connect: { id: dbGame.id } },
        user: { connect: { id: userId } },
        playerNumber: 1,
        isReady: true,
      } as any);

      const nowIso = new Date().toISOString();
      const gameState: InternalGameState = {
        gameId: roomCode,
        dbGameId: dbGame.id,
        roomCode,
        status: 'WAITING',
        difficulty: difficulty as any,
        players: [userId],
        maxPlayers: 2,
        currentTurn: userId,
        cardsState,
        moves: 0,
        playerScores: { [userId]: 0 },
        playerMatches: { [userId]: 0 },
        createdAt: nowIso,
        updatedAt: nowIso,
        winnerId: null,

        firstCardIndex: null,
        secondCardIndex: null,
        isResolving: false,
        pendingFlipbackTimeout: null,
        connectedUserIds: new Set([userId]),
        lastActivityAtMs: Date.now(),
        pendingAbandonTimeoutByUserId: new Map(),
      };

      this.games.set(roomCode, gameState);

      this.socketMeta.set(socket.id, { userId, roomCode });
      await socket.join(roomCode);

      const response: ServerCreatedGame = {
        gameId: roomCode,
        roomCode,
        gameState: toPublicGameState(gameState),
      };
      socket.emit(FROM_SERVER_MESSAGES.CREATED_GAME, response);
      // this.logger.log(`CREATED_GAME roomCode=${roomCode} dbGameId=${dbGame.id} player1=${userId}`);
      this.broadcastGameUpdated(roomCode);
    } catch (e) {
      this.logger.error(e);
      this.emitError(socket, {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create game',
      });
    }
  }

  @SubscribeMessage(FROM_CLIENT_MESSAGES.JOIN_GAME)
  async joinGame(
    @MessageBody() body: ClientJoinGame,
    @ConnectedSocket() socket: Socket,
  ) {
    try {
      const userId = body?.userId?.trim();
      const roomCode = body?.roomCode?.trim()?.toUpperCase();
      if (!userId || !roomCode) {
        return this.emitError(socket, {
          code: 'BAD_REQUEST',
          message: 'Missing userId or roomCode',
        });
      }

      // this.logger.log(`JOIN_GAME userId=${userId} roomCode=${roomCode}`);
      await this.ensureGuestUser(userId);

      const dbGame =
        await this.gamesService.findByRoomCodeWithPlayers(roomCode);
      if (!dbGame)
        return this.emitError(socket, {
          code: 'GAME_NOT_FOUND',
          message: 'Game not found',
          roomCode,
        });
      if (dbGame.status !== 'WAITING') {
        return this.emitError(socket, {
          code: 'GAME_NOT_WAITING',
          message: 'Game is not joinable',
          roomCode,
        });
      }
      if (dbGame.players.length >= (dbGame.maxPlayers || 2)) {
        return this.emitError(socket, {
          code: 'GAME_FULL',
          message: 'Game is full',
          roomCode,
        });
      }
      if (dbGame.players.some((p) => p.userId === userId)) {
        return this.emitError(socket, {
          code: 'ALREADY_IN_GAME',
          message: 'User already in this game',
          roomCode,
        });
      }

      const existing = this.games.get(roomCode);
      const cardsState: any[] = Array.isArray(existing?.cardsState)
        ? existing!.cardsState
        : (dbGame.cardsState as any[]) ||
          generateCardsState(dbGame.difficulty as any);

      await this.gameplayersService.create({
        game: { connect: { id: dbGame.id } },
        user: { connect: { id: userId } },
        playerNumber: 2,
        isReady: false,
      } as any);

      const creatorUserId =
        dbGame.players.find((p) => p.playerNumber === 1)?.userId ||
        dbGame.players[0]?.userId;
      const nextTurn = creatorUserId || dbGame.currentTurn || null;

      await this.gamesService.update(dbGame.id, {
        status: 'STARTING' as any,
        currentTurn: nextTurn,
        cardsState: cardsState as any,
      } as any);

      const nowIso = new Date().toISOString();
      const merged: InternalGameState =
        existing ||
        ({
          gameId: roomCode,
          dbGameId: dbGame.id,
          roomCode,
          status: 'STARTING',
          difficulty: dbGame.difficulty as any,
          players: [],
          maxPlayers: 2,
          currentTurn: nextTurn,
          cardsState: cardsState as any,
          moves: 0,
          playerScores: {},
          playerMatches: {},
          createdAt: dbGame.createdAt.toISOString(),
          updatedAt: nowIso,
          winnerId: dbGame.winnerId,

          firstCardIndex: null,
          secondCardIndex: null,
          isResolving: false,
          pendingFlipbackTimeout: null,
          connectedUserIds: new Set(),
          lastActivityAtMs: Date.now(),
          pendingAbandonTimeoutByUserId: new Map(),
        } satisfies InternalGameState);

      for (const p of dbGame.players) {
        if (!merged.players.includes(p.userId)) merged.players.push(p.userId);
        merged.playerScores[p.userId] ??= p.score ?? 0;
        merged.playerMatches[p.userId] ??= p.matches ?? 0;
      }
      if (!merged.players.includes(userId)) merged.players.push(userId);
      merged.playerScores[userId] ??= 0;
      merged.playerMatches[userId] ??= 0;
      merged.status = 'STARTING';
      merged.currentTurn = nextTurn;
      merged.cardsState = cardsState as any;
      merged.updatedAt = nowIso;
      merged.connectedUserIds.add(userId);
      merged.lastActivityAtMs = Date.now();

      this.games.set(roomCode, merged);

      this.socketMeta.set(socket.id, { userId, roomCode });
      await socket.join(roomCode);

      const response: ServerJoinedGame = {
        gameId: roomCode,
        roomCode,
        gameState: toPublicGameState(merged),
      };
      this.server.to(roomCode).emit(FROM_SERVER_MESSAGES.JOINED_GAME, response);
      // this.logger.log(
      //   `JOINED_GAME roomCode=${roomCode} player2=${userId} status=STARTING`,
      // );
      this.broadcastGameUpdated(roomCode);
    } catch (e) {
      this.logger.error(e);
      this.emitError(socket, {
        code: 'INTERNAL_ERROR',
        message: 'Failed to join game',
      });
    }
  }

  @SubscribeMessage(FROM_CLIENT_MESSAGES.PLAYER_READY)
  async playerReady(
    @MessageBody() body: ClientPlayerReady,
    @ConnectedSocket() socket: Socket,
  ) {
    try {
      const userId = body?.userId?.trim();
      const roomCode = body?.roomCode?.trim()?.toUpperCase();
      if (!userId || !roomCode) {
        return this.emitError(socket, {
          code: 'BAD_REQUEST',
          message: 'Missing userId or roomCode',
        });
      }
      const game = this.games.get(roomCode);
      if (!game)
        return this.emitError(socket, {
          code: 'GAME_NOT_FOUND',
          message: 'Game not found',
          roomCode,
        });
      if (!game.players.includes(userId)) {
        return this.emitError(socket, {
          code: 'NOT_IN_GAME',
          message: 'User is not in this game',
          roomCode,
        });
      }

      // this.logger.log(`PLAYER_READY userId=${userId} roomCode=${roomCode}`);
      await this.gameplayersService.updateByGameAndUser(game.dbGameId, userId, {
        isReady: true,
      } as any);
      game.connectedUserIds.add(userId);

      const dbPlayers = await this.gameplayersService.findManyByGame(
        game.dbGameId,
      );
      const allReady =
        dbPlayers.length === 2 && dbPlayers.every((p) => p.isReady);
      const bothConnected =
        game.players.length === 2 && game.connectedUserIds.size === 2;

      if (allReady && bothConnected && game.status !== 'ACTIVE') {
        game.status = 'ACTIVE';
        game.updatedAt = new Date().toISOString();
        game.lastActivityAtMs = Date.now();
        await this.gamesService.update(game.dbGameId, {
          status: 'ACTIVE' as any,
        } as any);

        const startPayload: ServerGameStart = {
          gameId: game.roomCode,
          roomCode: game.roomCode,
          gameState: toPublicGameState(game),
        };
        this.server
          .to(roomCode)
          .emit(FROM_SERVER_MESSAGES.GAME_START, startPayload);
        // this.logger.log(
        //   `GAME_START roomCode=${roomCode} currentTurn=${game.currentTurn}`,
        // );
      }

      this.broadcastGameUpdated(roomCode);
    } catch (e) {
      this.logger.error(e);
      this.emitError(socket, {
        code: 'INTERNAL_ERROR',
        message: 'Failed to set ready',
      });
    }
  }

  @SubscribeMessage(FROM_CLIENT_MESSAGES.REJOIN_GAME)
  async rejoinGame(
    @MessageBody() body: ClientRejoinGame,
    @ConnectedSocket() socket: Socket,
  ) {
    try {
      const userId = body?.userId?.trim();
      const roomCode = body?.roomCode?.trim()?.toUpperCase();
      if (!userId || !roomCode) {
        return this.emitError(socket, {
          code: 'BAD_REQUEST',
          message: 'Missing userId or roomCode',
        });
      }

      // this.logger.log(`REJOIN_GAME userId=${userId} roomCode=${roomCode}`);
      let game = this.games.get(roomCode);
      if (!game) {
        const dbGame =
          await this.gamesService.findByRoomCodeWithPlayers(roomCode);
        if (!dbGame)
          return this.emitError(socket, {
            code: 'GAME_NOT_FOUND',
            message: 'Game not found',
            roomCode,
          });
        if (!dbGame.players.some((p) => p.userId === userId)) {
          return this.emitError(socket, {
            code: 'NOT_IN_GAME',
            message: 'User is not in this game',
            roomCode,
          });
        }
        game = hydrateFromDb(dbGame);
        this.games.set(roomCode, game);
      }

      if (!game.players.includes(userId)) {
        return this.emitError(socket, {
          code: 'NOT_IN_GAME',
          message: 'User is not in this game',
          roomCode,
        });
      }
      if (game.status === 'ABANDONED') {
        return this.emitError(socket, {
          code: 'GAME_ABANDONED',
          message: 'Game was abandoned',
          roomCode,
        });
      }

      this.socketMeta.set(socket.id, { userId, roomCode });
      game.connectedUserIds.add(userId);
      game.lastActivityAtMs = Date.now();

      const abandonT = game.pendingAbandonTimeoutByUserId.get(userId);
      if (abandonT) {
        clearTimeout(abandonT);
        game.pendingAbandonTimeoutByUserId.delete(userId);
      }

      await socket.join(roomCode);

      const payload: ServerGameUpdated = { gameState: toPublicGameState(game) };
      socket.emit(FROM_SERVER_MESSAGES.GAME_UPDATED, payload);
      // this.logger.log(
      //   `REJOINED userId=${userId} roomCode=${roomCode} status=${game.status}`,
      // );
    } catch (e) {
      this.logger.error(e);
      this.emitError(socket, {
        code: 'INTERNAL_ERROR',
        message: 'Failed to rejoin game',
      });
    }
  }

  @SubscribeMessage(FROM_CLIENT_MESSAGES.MAKE_MOVE)
  async makeMove(
    @MessageBody() body: ClientMakeMove,
    @ConnectedSocket() socket: Socket,
  ) {
    const userId = body?.userId?.trim();
    const roomCode = body?.roomCode?.trim()?.toUpperCase();
    const cardIndex = body?.cardIndex;

    if (!userId || !roomCode || typeof cardIndex !== 'number') {
      return this.emitError(socket, {
        code: 'BAD_REQUEST',
        message: 'Missing userId, roomCode, or cardIndex',
      });
    }

    const game = this.games.get(roomCode);
    if (!game)
      return this.emitError(socket, {
        code: 'GAME_NOT_FOUND',
        message: 'Game not active in memory',
        roomCode,
      });
    if (game.status !== 'ACTIVE')
      return this.emitError(socket, {
        code: 'GAME_NOT_ACTIVE',
        message: 'Game is not active',
        roomCode,
      });
    if (game.currentTurn !== userId)
      return this.emitError(socket, {
        code: 'NOT_YOUR_TURN',
        message: 'Not your turn',
        roomCode,
      });
    if (game.isResolving)
      return this.emitError(socket, {
        code: 'INVALID_MOVE',
        message: 'Wait for resolution',
        roomCode,
      });
    if (
      !Number.isInteger(cardIndex) ||
      cardIndex < 0 ||
      cardIndex >= game.cardsState.length
    ) {
      return this.emitError(socket, {
        code: 'INVALID_MOVE',
        message: 'Invalid cardIndex',
        roomCode,
      });
    }

    const card = game.cardsState[cardIndex];
    if (!card || card.flipped || card.matched) {
      return this.emitError(socket, {
        code: 'INVALID_MOVE',
        message: 'Card already flipped/matched',
        roomCode,
      });
    }

    // this.logger.log(
    //   `MAKE_MOVE userId=${userId} roomCode=${roomCode} cardIndex=${cardIndex}`,
    // );
    game.lastActivityAtMs = Date.now();
    game.connectedUserIds.add(userId);
    this.socketMeta.set(socket.id, { userId, roomCode });

    card.flipped = true;
    game.updatedAt = new Date().toISOString();

    if (game.firstCardIndex === null) {
      game.firstCardIndex = cardIndex;
      await this.persistGameState(game);
      this.broadcastGameUpdated(roomCode);
      return;
    }

    if (game.secondCardIndex !== null) {
      return this.emitError(socket, {
        code: 'INVALID_MOVE',
        message: 'Second card already selected',
        roomCode,
      });
    }
    if (game.firstCardIndex === cardIndex) {
      return this.emitError(socket, {
        code: 'INVALID_MOVE',
        message: 'Cannot select same card twice',
        roomCode,
      });
    }

    game.secondCardIndex = cardIndex;
    game.isResolving = true;

    await this.persistGameState(game);
    this.broadcastGameUpdated(roomCode);

    const firstIdx = game.firstCardIndex;
    const secondIdx = game.secondCardIndex;
    const first = game.cardsState[firstIdx];
    const second = game.cardsState[secondIdx];
    const isMatch = first.image === second.image;
    // this.logger.log(
    //   `RESOLVE_MOVE roomCode=${roomCode} isMatch=${isMatch} first=${firstIdx} second=${secondIdx}`,
    // );

    const moveNumber = game.moves + 1;
    game.moves = moveNumber;

    const playerRow = await this.gameplayersService.findByGameAndUser(
      game.dbGameId,
      userId,
    );
    if (!playerRow) {
      game.isResolving = false;
      return this.emitError(socket, {
        code: 'NOT_IN_GAME',
        message: 'Player not in game',
        roomCode,
      });
    }

    await this.gamemovesService.create({
      game: { connect: { id: game.dbGameId } },
      player: { connect: { id: playerRow.id } },
      moveNumber,
      cardIndex1: firstIdx,
      cardIndex2: secondIdx,
      isMatch,
    } as any);

    await this.gameplayersService.update(playerRow.id, {
      moves: { increment: 1 },
    } as any);

    if (isMatch) {
      first.matched = true;
      second.matched = true;
      game.playerScores[userId] = (game.playerScores[userId] || 0) + 1;
      game.playerMatches[userId] = (game.playerMatches[userId] || 0) + 1;

      await this.gameplayersService.update(playerRow.id, {
        score: { increment: 1 },
        matches: { increment: 1 },
      } as any);

      game.firstCardIndex = null;
      game.secondCardIndex = null;
      game.isResolving = false;
      game.updatedAt = new Date().toISOString();

      await this.persistGameState(game);
      this.broadcastGameUpdated(roomCode);
      await this.maybeFinishGame(game);
      return;
    }

    const opponentId = getOpponentId(game.players, userId);
    game.pendingFlipbackTimeout = setTimeout(() => {
      const latest = this.games.get(roomCode);
      if (!latest || latest.status !== 'ACTIVE') return;

      const fi = latest.firstCardIndex;
      const si = latest.secondCardIndex;
      if (fi !== null && si !== null) {
        latest.cardsState[fi].flipped = false;
        latest.cardsState[si].flipped = false;
      }
      latest.firstCardIndex = null;
      latest.secondCardIndex = null;
      latest.isResolving = false;
      latest.pendingFlipbackTimeout = null;
      latest.currentTurn = opponentId || latest.currentTurn;
      latest.updatedAt = new Date().toISOString();
      latest.lastActivityAtMs = Date.now();

      void this.persistGameState(latest).then(() => {
        this.broadcastGameUpdated(roomCode);
      });
    }, 750);

    game.updatedAt = new Date().toISOString();
    await this.persistGameState(game);
    this.broadcastGameUpdated(roomCode);
  }

  // ---- lifecycle & cleanup ----
  private async handleDisconnect(socket: Socket, reason: string) {
    const meta = this.socketMeta.get(socket.id);
    if (!meta?.userId || !meta?.roomCode) return;
    const { userId, roomCode } = meta;
    this.socketMeta.delete(socket.id);

    const game = this.games.get(roomCode);
    if (!game) return;

    game.connectedUserIds.delete(userId);
    game.lastActivityAtMs = Date.now();

    if (game.status === 'ACTIVE') {
      const existing = game.pendingAbandonTimeoutByUserId.get(userId);
      if (existing) clearTimeout(existing);

      const t = setTimeout(() => {
        const latest = this.games.get(roomCode);
        if (!latest) return;
        if (latest.connectedUserIds.has(userId)) return;
        void this.abandonGame(latest, `Player disconnected (${reason})`);
      }, 30_000);
      game.pendingAbandonTimeoutByUserId.set(userId, t);

      this.server.to(roomCode).emit(FROM_SERVER_MESSAGES.ERROR, {
        code: 'GAME_ABANDONED',
        message: 'Opponent disconnected (waiting 30s before abandoning)',
        roomCode,
      } satisfies ServerError);
    }

    this.broadcastGameUpdated(roomCode);
  }

  private async cleanupWaitingGames() {
    const now = Date.now();
    for (const game of this.games.values()) {
      if (game.status !== 'WAITING') continue;
      if (now - game.lastActivityAtMs < 5 * 60_000) continue;
      await this.abandonGame(game, 'WAITING timeout (5 minutes)');
    }
  }

  private async abandonGame(game: InternalGameState, reason: string) {
    game.status = 'ABANDONED';
    game.updatedAt = new Date().toISOString();
    await this.gamesService.update(game.dbGameId, {
      status: 'ABANDONED' as any,
      endedAt: new Date(),
    } as any);

    this.server.to(game.roomCode).emit(FROM_SERVER_MESSAGES.ERROR, {
      code: 'GAME_ABANDONED',
      message: `Game abandoned: ${reason}`,
      roomCode: game.roomCode,
    } satisfies ServerError);
    this.broadcastGameUpdated(game.roomCode);
    this.games.delete(game.roomCode);
  }

  // ---- persistence & broadcasts ----
  private broadcastGameUpdated(roomCode: string) {
    const game = this.games.get(roomCode);
    if (!game) return;
    const payload: ServerGameUpdated = { gameState: toPublicGameState(game) };
    this.server.to(roomCode).emit(FROM_SERVER_MESSAGES.GAME_UPDATED, payload);
    // this.logger.debug(
    //   `GAME_UPDATED roomCode=${roomCode} status=${game.status} turn=${game.currentTurn} moves=${game.moves}`,
    // );
  }

  private emitError(socket: Socket, err: ServerError) {
    socket.emit(FROM_SERVER_MESSAGES.ERROR, err);
  }

  private async persistGameState(game: InternalGameState) {
    await this.gamesService.update(game.dbGameId, {
      status: game.status as any,
      difficulty: game.difficulty as any,
      cardsCount: game.cardsState.length,
      cardsState: game.cardsState as any,
      currentTurn: game.currentTurn,
      winnerId: game.winnerId || null,
      endedAt:
        game.status === 'FINISHED' || game.status === 'ABANDONED'
          ? new Date()
          : null,
    } as any);
  }

  private async maybeFinishGame(game: InternalGameState) {
    const totalPairs = Math.floor(game.cardsState.length / 2);
    const matchedCards = game.cardsState.filter((c) => c.matched).length;
    const matches = matchedCards / 2;
    if (matches < totalPairs) return;

    const [p1, p2] = game.players;
    const s1 = p1 ? game.playerScores[p1] || 0 : 0;
    const s2 = p2 ? game.playerScores[p2] || 0 : 0;
    const winnerId = s1 === s2 ? null : s1 > s2 ? p1 : p2;

    game.status = 'FINISHED';
    game.winnerId = winnerId;
    game.updatedAt = new Date().toISOString();

    await this.gamesService.update(game.dbGameId, {
      status: 'FINISHED' as any,
      winnerId,
      endedAt: new Date(),
      cardsState: game.cardsState as any,
    } as any);

    if (winnerId) {
      await this.gameplayersService.updateManyByGame(game.dbGameId, {
        isWinner: false,
      } as any);
      await this.gameplayersService.updateByGameAndUser(
        game.dbGameId,
        winnerId,
        { isWinner: true } as any,
      );
    }

    const durationSeconds = this.getGameDurationSeconds(game);
    const statsWrites = game.players.map(async (playerId) => {
      const score = game.playerScores[playerId] || 0;
      const won = winnerId === playerId;

      try {
        await this.profileService.recordGameResult({
          userId: playerId,
          score,
          won,
          durationSeconds,
        });
      } catch (error) {
        this.logger.error(
          `Failed to update profile stats for user=${playerId}`,
          error as any,
        );
      }

      try {
        await this.leaderboardentriesService.recordGameResult({
          userId: playerId,
          score,
          won,
          durationSeconds,
        });
      } catch (error) {
        this.logger.error(
          `Failed to update leaderboard stats for user=${playerId}`,
          error as any,
        );
      }
    });
    await Promise.allSettled(statsWrites);

    const payload: ServerGameEnd = { gameState: toPublicGameState(game) };
    this.server.to(game.roomCode).emit(FROM_SERVER_MESSAGES.GAME_END, payload);
    this.games.delete(game.roomCode);
  }

  private getGameDurationSeconds(game: InternalGameState) {
    const startedAtMs = new Date(game.createdAt).getTime();
    if (Number.isNaN(startedAtMs)) return null;
    const elapsedSeconds = Math.floor((Date.now() - startedAtMs) / 1000);
    return Math.max(elapsedSeconds, 1);
  }

  private async generateUniqueRoomCode(): Promise<string> {
    for (let i = 0; i < 50; i++) {
      const code = randomRoomCode();
      if (this.games.has(code)) continue;
      const exists = await this.gamesService.findByRoomCode(code);
      if (!exists) return code;
    }
    return randomRoomCode() + randomRoomCode().slice(0, 2);
  }

  private async ensureGuestUser(userId: string) {
    await this.usersService.upsertById({
      id: userId,
      username: `guest_${userId}`,
      password: userId,
      avatar: null,
    } as any);
  }
}

type InternalGameState = GameState & {
  firstCardIndex: number | null;
  secondCardIndex: number | null;
  isResolving: boolean;
  pendingFlipbackTimeout: NodeJS.Timeout | null;
  connectedUserIds: Set<string>;
  lastActivityAtMs: number;
  pendingAbandonTimeoutByUserId: Map<string, NodeJS.Timeout>;
};

function toPublicGameState(game: InternalGameState): GameState {
  return {
    gameId: game.gameId,
    dbGameId: game.dbGameId,
    roomCode: game.roomCode,
    status: game.status,
    difficulty: game.difficulty,
    players: [...game.players],
    maxPlayers: 2,
    currentTurn: game.currentTurn,
    cardsState: game.cardsState.map((c) => ({ ...c })),
    moves: game.moves,
    playerScores: { ...game.playerScores },
    playerMatches: { ...game.playerMatches },
    createdAt: game.createdAt,
    updatedAt: game.updatedAt,
    winnerId: game.winnerId ?? null,
  };
}

function randomRoomCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = '';
  for (let i = 0; i < 6; i++)
    out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateCardsState(difficulty: 'EASY' | 'HARD') {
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

  const base =
    difficulty === 'HARD' ? [...imagesEasy, ...imagesHardExtra] : imagesEasy;
  const pairs = [...base, ...base];
  const shuffled = shuffle(pairs);
  return shuffled.map((img, idx) => ({
    id: idx,
    image: img,
    flipped: false,
    matched: false,
  }));
}

function getOpponentId(players: string[], userId: string): string | null {
  for (const p of players) if (p && p !== userId) return p;
  return null;
}

function hydrateFromDb(dbGame: any): InternalGameState {
  const players: string[] = (dbGame.players || [])
    .slice()
    .sort((a: any, b: any) => (a.playerNumber || 0) - (b.playerNumber || 0))
    .map((p: any) => p.userId);

  const playerScores: Record<string, number> = {};
  const playerMatches: Record<string, number> = {};
  for (const p of dbGame.players || []) {
    playerScores[p.userId] = p.score ?? 0;
    playerMatches[p.userId] = p.matches ?? 0;
  }

  const cardsState =
    (dbGame.cardsState as any[]) ||
    generateCardsState(dbGame.difficulty as any);

  return {
    gameId: dbGame.roomCode,
    dbGameId: dbGame.id,
    roomCode: dbGame.roomCode,
    status: dbGame.status,
    difficulty: dbGame.difficulty,
    players,
    maxPlayers: dbGame.maxPlayers || 2,
    currentTurn: dbGame.currentTurn,
    cardsState,
    moves: 0,
    playerScores,
    playerMatches,
    createdAt: dbGame.createdAt.toISOString(),
    updatedAt: dbGame.updatedAt.toISOString(),
    winnerId: dbGame.winnerId ?? null,

    firstCardIndex: null,
    secondCardIndex: null,
    isResolving: false,
    pendingFlipbackTimeout: null,
    connectedUserIds: new Set(),
    lastActivityAtMs: Date.now(),
    pendingAbandonTimeoutByUserId: new Map(),
  };
}
