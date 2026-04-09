export type Difficulty = 'EASY' | 'HARD';
export type GameStatus =
  | 'WAITING'
  | 'STARTING'
  | 'ACTIVE'
  | 'PAUSED'
  | 'FINISHED'
  | 'ABANDONED';

export type CardState = {
  id: number;
  image: string;
  flipped: boolean;
  matched: boolean;
};

export type GameState = {
  gameId: string;
  dbGameId: string;
  roomCode: string;
  status: GameStatus;
  difficulty: Difficulty;
  players: string[];
  maxPlayers: 2;
  currentTurn: string | null;
  cardsState: CardState[];
  moves: number;
  playerScores: Record<string, number>;
  playerMatches: Record<string, number>;
  createdAt: string;
  updatedAt: string;
  winnerId?: string | null;
};

export type ClientCreateGame = {
  userId: string;
  difficulty: Difficulty;
};

export type ClientJoinGame = {
  userId: string;
  roomCode: string;
};

export type ClientRejoinGame = {
  userId: string;
  roomCode: string;
};

export type ClientPlayerReady = {
  userId: string;
  roomCode: string;
};

export type ClientMakeMove = {
  userId: string;
  roomCode: string;
  cardIndex: number;
};

export type ServerCreatedGame = {
  gameId: string;
  roomCode: string;
  gameState: GameState;
};

export type ServerJoinedGame = {
  gameId: string;
  roomCode: string;
  gameState: GameState;
};

export type ServerGameUpdated = {
  gameState: GameState;
};

export type ServerGameStart = {
  gameId: string;
  roomCode: string;
  gameState: GameState;
};

export type ServerGameEnd = {
  gameState: GameState;
};

export type ServerError = {
  code:
    | 'BAD_REQUEST'
    | 'GAME_NOT_FOUND'
    | 'GAME_NOT_WAITING'
    | 'GAME_FULL'
    | 'NOT_YOUR_TURN'
    | 'INVALID_MOVE'
    | 'GAME_NOT_ACTIVE'
    | 'ALREADY_IN_GAME'
    | 'INTERNAL_ERROR'
    | 'GAME_ABANDONED'
    | 'NOT_IN_GAME';
  message: string;
  roomCode?: string;
};
