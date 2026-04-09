/* eslint-disable */

import { Args, Field, ID, InputType, Mutation, Query, Resolver, } from '@nestjs/graphql';
import { IsOptional, IsString, MinLength } from 'class-validator';
import { UserType } from './types/user';
import { UsersService } from '../users/users.service';

@Resolver()
export class GraphResolver {
  @Query(() => String)
  hello() {
    return 'Hello from grahpql';
  }
}


@InputType()
export class CreateUserInput {
  @Field()
  @IsString()
  @MinLength(3)
  username: string;

  @Field()
  @IsString()
  @MinLength(6)
  password: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  avatar?: string;
}

@Resolver(() => UserType)
export class UserResolver {
  constructor(private service: UsersService) {}

  @Query(() => [UserType])
  async users() {
    return this.service.findAll();
  }

  @Query(() => UserType, { nullable: true })
  async user(@Args('id', { type: () => ID }) id: string) {
    return this.service.findOne(id);
  }

  @Mutation(() => UserType)
  async createUser(@Args('input') input: CreateUserInput) {
    return await this.service.create({
      username: input.username,
      password: input.password,
      avatar: input.avatar,
    });
  }
}

