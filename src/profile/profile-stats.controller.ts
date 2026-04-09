import { Controller, Get, Req, UnauthorizedException } from '@nestjs/common';
import { ProfileService } from './profile.service';
import { AuthService } from '../auth/auth.service';
import type { Request } from 'express';

@Controller('api/profile')
export class ProfileStatsController {
  constructor(
    private readonly profileService: ProfileService,
    private readonly authService: AuthService,
  ) {}

  @Get('stats')
  async getStats(@Req() req: Request) {
    const token = (req as any).cookies?.token as string | undefined;
    if (!token) {
      throw new UnauthorizedException('Unauthorized');
    }

    let userId = '';
    try {
      const payload = this.authService.verifyToken(token);
      userId = payload.sub;
    } catch {
      throw new UnauthorizedException('Unauthorized');
    }

    return this.profileService.getBffStats(userId);
  }
}
