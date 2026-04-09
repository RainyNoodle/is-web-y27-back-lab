import { Module } from '@nestjs/common';
import { GraphResolver, UserResolver } from './graph.resolver';
import { UsersService } from '../users/users.service';

@Module({
  providers: [GraphResolver, UserResolver, UsersService],
})
export class GraphModule {}
