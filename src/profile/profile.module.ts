import { Module } from '@nestjs/common';
import { ProfileService } from './profile.service';
import { ProfileController } from './profile.controller';
import { DatabaseModule } from '../database/database.module';
import { ProfileStatsController } from './profile-stats.controller';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [ProfileController, ProfileStatsController],
  providers: [ProfileService],
  exports: [ProfileService],
})
export class ProfileModule {}
