export const FROM_CLIENT_MESSAGES = {
  CONNECTION: 'connection',
  NEW_MESSAGE: 'newMessage',
  CREATE_GAME: 'createGame',
  JOIN_GAME: 'joinGame',
  MAKE_MOVE: 'makeMove',
  REJOIN_GAME: 'rejoinGame',
  PLAYER_READY: 'playerReady',
} as const;

export const FROM_SERVER_MESSAGES = {
  CONNECT: 'connect',
  ON_MESSAGE: 'onMessage',
  CREATED_GAME: 'createdGame',
  JOINED_GAME: 'joinedGame',
  GAME_START: 'gameStart',
  GAME_UPDATED: 'gameUpdated',
  GAME_END: 'gameEnd',
  ERROR: 'error',
} as const;
