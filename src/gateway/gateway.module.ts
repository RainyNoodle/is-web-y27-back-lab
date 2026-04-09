import { Module } from '@nestjs/common';
import { GatewayGateway } from './gateway.gateway';
import { UsersModule } from '../users/users.module';
import { GamesModule } from '../games/games.module';
import { GameplayersModule } from '../gameplayers/gameplayers.module';
import { GamemovesModule } from '../gamemoves/gamemoves.module';
import { ProfileModule } from '../profile/profile.module';
import { LeaderboardentriesModule } from '../leaderboardentries/leaderboardentries.module';

@Module({
  imports: [
    UsersModule,
    GamesModule,
    GameplayersModule,
    GamemovesModule,
    ProfileModule,
    LeaderboardentriesModule,
  ],
  providers: [GatewayGateway],
})
export class GatewayModule {}
