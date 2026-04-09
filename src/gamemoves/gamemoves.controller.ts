import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { GamemovesService } from './gamemoves.service';
import { Prisma } from '@prisma/client';

@Controller('gamemoves')
export class GamemovesController {
  constructor(private readonly gamemovesService: GamemovesService) {}

  @Post()
  create(@Body() createGamemoveDto: Prisma.GameMoveCreateInput) {
    return this.gamemovesService.create(createGamemoveDto);
  }

  @Get()
  findAll() {
    return this.gamemovesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.gamemovesService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateGamemoveDto: Prisma.GameMoveUpdateInput,
  ) {
    return this.gamemovesService.update(id, updateGamemoveDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.gamemovesService.remove(id);
  }
}
