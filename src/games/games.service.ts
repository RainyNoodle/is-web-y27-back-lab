import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class GamesService {
  constructor(private readonly databaseService: DatabaseService) {}
  create(createGameDto: Prisma.GameCreateInput) {
    return this.databaseService.game.create({ data: createGameDto });
  }

  findAll() {
    return this.databaseService.game.findMany({});
  }

  findOne(id: string) {
    return this.databaseService.game.findUnique({ where: { id: id } });
  }

  findByRoomCode(roomCode: string) {
    return this.databaseService.game.findUnique({ where: { roomCode } });
  }

  findByRoomCodeWithPlayers(roomCode: string) {
    return this.databaseService.game.findUnique({
      where: { roomCode },
      include: { players: true },
    });
  }

  update(id: string, updateGameDto: Prisma.GameUpdateInput) {
    return this.databaseService.game.update({
      where: { id: id },
      data: updateGameDto,
    });
  }

  remove(id: string) {
    return this.databaseService.game.delete({ where: { id: id } });
  }
}
