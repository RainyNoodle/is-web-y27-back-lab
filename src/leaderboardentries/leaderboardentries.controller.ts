import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { LeaderboardentriesService } from './leaderboardentries.service';
import { Prisma } from '@prisma/client';

@Controller('leaderboardentries')
export class LeaderboardentriesController {
  constructor(
    private readonly leaderboardentriesService: LeaderboardentriesService,
  ) {}

  @Post()
  create(
    @Body() createLeaderboardentryDto: Prisma.LeaderboardEntryCreateInput,
  ) {
    return this.leaderboardentriesService.create(createLeaderboardentryDto);
  }

  @Get()
  findAll() {
    return this.leaderboardentriesService.findAll();
  }

  @Get('top')
  findTop(@Query('limit') limit?: string) {
    const parsed = Number(limit);
    const safeLimit =
      Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 100) : 10;
    return this.leaderboardentriesService.findTop(safeLimit);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.leaderboardentriesService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateLeaderboardentryDto: Prisma.LeaderboardEntryUpdateInput,
  ) {
    return this.leaderboardentriesService.update(id, updateLeaderboardentryDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.leaderboardentriesService.remove(id);
  }
}
