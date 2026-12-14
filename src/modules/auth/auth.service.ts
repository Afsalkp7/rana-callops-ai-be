
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

import {
  UsersService,
} from '../users/users.service.js';

import {
  UserStatus,
} from '../users/enums/user-status.enum.js';

import {
  PasswordService,
} from './services/password.service.js';

import type { LoginDto } from './dto/login.dto.js';

import type {
  JwtPayload,
} from './interfaces/jwt-payload.interface.js';

import type {
  AuthenticatedUser,
} from './interfaces/authenticated-user.interface.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly passwordService: PasswordService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const user =
      await this.usersService
        .findByEmailWithPassword(dto.email);

    if (
      !user ||
      user.status !== UserStatus.ACTIVE
    ) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    const isPasswordValid =
      await this.passwordService.compare(
        dto.password,
        user.passwordHash,
      );

    if (!isPasswordValid) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    const payload: JwtPayload = {
      sub: user._id.toString(),
      platformRole: user.platformRole,
    };

    const accessToken =
      await this.jwtService.signAsync(payload);

    await this.usersService.updateLastLogin(
      user._id.toString(),
    );

    const authenticatedUser: AuthenticatedUser = {
      id: user._id.toString(),
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      platformRole: user.platformRole,
    };

    return {
      message: 'Login successful',

      data: {
        accessToken,
        tokenType: 'Bearer',

        expiresIn: Number(
          this.configService.getOrThrow(
            'JWT_EXPIRES_IN_SECONDS',
          ),
        ),

        user: authenticatedUser,
      },
    };
  }
}
