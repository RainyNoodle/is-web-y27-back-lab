import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class GamemovesService {
  constructor(private readonly databaseService: DatabaseService) {}
  create(createGamemoveDto: Prisma.GameMoveCreateInput) {
    return this.databaseService.gameMove.create({ data: createGamemoveDto });
  }

  countByGame(gameId: string) {
    return this.databaseService.gameMove.count({ where: { gameId } });
  }

  findAll() {
    return this.databaseService.gameMove.findMany({});
  }

  findOne(id: string) {
    return this.databaseService.gameMove.findUnique({ where: { id: id } });
  }

  update(id: string, updateGamemoveDto: Prisma.GameMoveUpdateInput) {
    return this.databaseService.gameMove.update({
      where: { id: id },
      data: updateGamemoveDto,
    });
  }

  remove(id: string) {
    return this.databaseService.gameMove.delete({ where: { id: id } });
  }
}
