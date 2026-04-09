import { Module } from '@nestjs/common';
import { GameplayersService } from './gameplayers.service';
import { GameplayersController } from './gameplayers.controller';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [GameplayersController],
  providers: [GameplayersService],
  exports: [GameplayersService],
})
export class GameplayersModule {}
