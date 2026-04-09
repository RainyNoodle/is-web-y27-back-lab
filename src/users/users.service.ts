import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(private readonly databaseService: DatabaseService) {}

  async create(createUserDto: Prisma.UserCreateInput) {
    return this.databaseService.user.create({ data: createUserDto });
  }

  async upsertById(createUserDto: Prisma.UserCreateInput) {
    if (!createUserDto.id) {
      return this.databaseService.user.create({ data: createUserDto });
    }
    return this.databaseService.user.upsert({
      where: { id: createUserDto.id },
      update: {},
      create: createUserDto,
    });
  }

  async findAll() {
    return this.databaseService.user.findMany({});
  }

  async findOne(id: string) {
    const user = await this.databaseService.user.findUnique({
      where: { id: id },
    });
    if (!user) {
      throw new NotFoundException(`User with ID "${id}" not found`);
    }

    return user;
  }

  async update(id: string, updateUserDto: Prisma.UserUpdateInput) {
    await this.findOne(id);
    return this.databaseService.user.update({
      where: { id: id },
      data: updateUserDto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.databaseService.user.delete({ where: { id: id } });
  }
}
