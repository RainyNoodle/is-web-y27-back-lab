import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class GameplayersService {
  constructor(private readonly databaseService: DatabaseService) {}
  create(createGameplayerDto: Prisma.GamePlayerCreateInput) {
    return this.databaseService.gamePlayer.create({
      data: createGameplayerDto,
    });
  }

  findAll() {
    return this.databaseService.gamePlayer.findMany({});
  }

  findOne(id: string) {
    return this.databaseService.gamePlayer.findUnique({ where: { id: id } });
  }

  findByGameAndUser(gameId: string, userId: string) {
    return this.databaseService.gamePlayer.findUnique({
      where: { gameId_userId: { gameId, userId } },
    });
  }

  findManyByGame(gameId: string) {
    return this.databaseService.gamePlayer.findMany({ where: { gameId } });
  }

  updateByGameAndUser(
    gameId: string,
    userId: string,
    data: Prisma.GamePlayerUpdateInput,
  ) {
    return this.databaseService.gamePlayer.update({
      where: { gameId_userId: { gameId, userId } },
      data,
    });
  }

  updateManyByGame(
    gameId: string,
    data: Prisma.GamePlayerUpdateManyMutationInput,
  ) {
    return this.databaseService.gamePlayer.updateMany({
      where: { gameId },
      data,
    });
  }

  update(id: string, updateGameplayerDto: Prisma.GamePlayerUpdateInput) {
    return this.databaseService.gamePlayer.update({
      where: { id: id },
      data: updateGameplayerDto,
    });
  }

  remove(id: string) {
    return this.databaseService.gamePlayer.delete({ where: { id: id } });
  }
}
