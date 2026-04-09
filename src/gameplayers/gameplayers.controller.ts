import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { GameplayersService } from './gameplayers.service';
import { Prisma } from '@prisma/client';

@Controller('gameplayers')
export class GameplayersController {
  constructor(private readonly gameplayersService: GameplayersService) {}

  @Post()
  create(@Body() createGameplayerDto: Prisma.GamePlayerCreateInput) {
    return this.gameplayersService.create(createGameplayerDto);
  }

  @Get()
  findAll() {
    return this.gameplayersService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.gameplayersService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateGameplayerDto: Prisma.GamePlayerUpdateInput,
  ) {
    return this.gameplayersService.update(id, updateGameplayerDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.gameplayersService.remove(id);
  }
}
