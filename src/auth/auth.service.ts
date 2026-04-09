import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import { Prisma } from '@prisma/client';

@Injectable()
export class AuthService {
  private readonly jwtSecret: string | undefined;
  private readonly jwtExpiresIn = '7d';

  constructor(private readonly databaseService: DatabaseService) {
    this.jwtSecret = process.env.JWT_SECRET;
    if (!this.jwtSecret) {
      throw new Error('JWT_SECRET is not defined');
    }
  }

  async register(username: string, password: string) {
    const hashedPassword = await bcrypt.hash(password, 10);
    let user: {
      id: string;
      username: string;
      password: string;
      avatar: string | null;
    };
    try {
      user = await this.databaseService.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            username,
            password: hashedPassword,
          },
        });

        await tx.profile.create({
          data: {
            userId: createdUser.id,
            bio: null,
            totalGames: 0,
            totalWins: 0,
            bestScore: null,
            bestTime: null,
          },
        });

        return createdUser;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Username already exists');
      }
      throw error;
    }

    return {
      user,
      token: this.signToken(user.id, user.username),
    };
  }

  async login(username: string, password: string) {
    const user = await this.databaseService.user.findUnique({
      where: { username },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return {
      user,
      token: this.signToken(user.id, user.username),
    };
  }

  verifyToken(token: string) {
    const decoded = jwt.verify(token, this.jwtSecret as string) as {
      sub: string;
      username: string;
    };
    return decoded;
  }

  getJwtCookieOptions() {
    return {
      httpOnly: true,
      sameSite: 'none' as const,
      secure: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    };
  }

  private signToken(userId: string, username: string) {
    return jwt.sign({ sub: userId, username }, this.jwtSecret as string, {
      expiresIn: this.jwtExpiresIn,
    });
  }
}
