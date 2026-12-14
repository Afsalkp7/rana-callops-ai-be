
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import type {
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';

import type { Request } from 'express';

import {
  UsersService,
} from '../../users/users.service.js';

import type {
  JwtPayload,
} from '../interfaces/jwt-payload.interface.js';

import type {
  AuthenticatedUser,
} from '../interfaces/authenticated-user.interface.js';

type AuthenticatedRequest = Request & {
  user?: AuthenticatedUser;
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException(
        'Access token is required',
      );
    }

    let payload: JwtPayload;

    try {
      payload =
        await this.jwtService
          .verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired access token',
      );
    }

    if (typeof payload.sub !== 'string') {
      throw new UnauthorizedException(
        'Invalid token payload',
      );
    }

    const user =
      await this.usersService.findActiveById(
        payload.sub,
      );

    if (!user) {
      throw new UnauthorizedException(
        'User account is unavailable',
      );
    }

    request.user = {
      id: user._id.toString(),
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      platformRole: user.platformRole,
    };

    return true;
  }

  private extractToken(
    request: Request,
  ): string | undefined {
    const authorization =
      request.headers.authorization;

    if (!authorization) {
      return undefined;
    }

    const match =
      /^Bearer\s+(\S+)$/i.exec(authorization);

    return match?.[1];
  }
}
