import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GatewayModule } from './gateway/gateway.module';
// import { SocketModule } from './socket/socket.module';
import { DatabaseModule } from './database/database.module';
import { UsersModule } from './users/users.module';
import { GamesModule } from './games/games.module';
import { GamemovesModule } from './gamemoves/gamemoves.module';
import { GameplayersModule } from './gameplayers/gameplayers.module';
import { ProfileModule } from './profile/profile.module';
import { LeaderboardentriesModule } from './leaderboardentries/leaderboardentries.module';
import { GraphQLModule } from '@nestjs/graphql';
import { GraphModule } from './graph/graph.module';
import { ApolloDriver } from '@nestjs/apollo';
import { AuthModule } from './auth/auth.module';
import { AuthMiddleware } from './auth/auth.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    GraphQLModule.forRoot({
      driver: ApolloDriver,
      autoSchemaFile: true,
    }),
    GatewayModule,
    // SocketModule,
    DatabaseModule,
    UsersModule,
    GamesModule,
    GamemovesModule,
    GameplayersModule,
    ProfileModule,
    LeaderboardentriesModule,
    AuthModule,
    GraphModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(AuthMiddleware)
      .exclude(
        { path: 'auth/register', method: RequestMethod.ALL },
        { path: 'auth/login', method: RequestMethod.ALL },
        { path: 'auth/logout', method: RequestMethod.ALL },
        { path: 'api', method: RequestMethod.ALL },
        { path: 'api/(.*)', method: RequestMethod.ALL },
      )
      .forRoutes(
        { path: 'users/me', method: RequestMethod.ALL },
        { path: 'users', method: RequestMethod.ALL },
        { path: 'users/(.*)', method: RequestMethod.ALL },
        { path: 'games', method: RequestMethod.ALL },
        { path: 'games/(.*)', method: RequestMethod.ALL },
        { path: 'gamemoves', method: RequestMethod.ALL },
        { path: 'gamemoves/(.*)', method: RequestMethod.ALL },
        { path: 'gameplayers', method: RequestMethod.ALL },
        { path: 'gameplayers/(.*)', method: RequestMethod.ALL },
        { path: 'profile', method: RequestMethod.ALL },
        { path: 'profile/(.*)', method: RequestMethod.ALL },
        { path: 'leaderboardentries', method: RequestMethod.ALL },
        { path: 'leaderboardentries/(.*)', method: RequestMethod.ALL },
      );
  }
}
