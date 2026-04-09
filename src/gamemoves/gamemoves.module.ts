import { Module } from '@nestjs/common';
import { GamemovesService } from './gamemoves.service';
import { GamemovesController } from './gamemoves.controller';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [GamemovesController],
  providers: [GamemovesService],
  exports: [GamemovesService],
})
export class GamemovesModule {}
