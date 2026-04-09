import { Module } from '@nestjs/common';
import { LeaderboardentriesService } from './leaderboardentries.service';
import { LeaderboardentriesController } from './leaderboardentries.controller';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [LeaderboardentriesController],
  providers: [LeaderboardentriesService],
  exports: [LeaderboardentriesService],
})
export class LeaderboardentriesModule {}
