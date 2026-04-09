import {
  Injectable,
  NestMiddleware,
  UnauthorizedException,
} from '@nestjs/common';
import { NextFunction, Response } from 'express';
import { AuthService } from './auth.service';
import { AuthenticatedRequest } from './auth.types';

@Injectable()
export class AuthMiddleware implements NestMiddleware {
  constructor(private readonly authService: AuthService) {}

  use(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
    const token = req.cookies?.token as string | undefined;
    if (!token) {
      throw new UnauthorizedException('Unauthorized');
    }

    try {
      const payload = this.authService.verifyToken(token);
      req.userId = payload.sub;
      next();
    } catch {
      throw new UnauthorizedException('Unauthorized');
    }
  }
}
