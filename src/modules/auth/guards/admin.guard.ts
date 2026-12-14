
import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';

import type {
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';

import {
  PlatformRole,
} from '../../users/enums/platform-role.enum.js';

import type {
  AuthenticatedUser,
} from '../interfaces/authenticated-user.interface.js';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(
    context: ExecutionContext,
  ): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{
        user?: AuthenticatedUser;
      }>();

    const user = request.user;

    if (!user) {
      throw new UnauthorizedException(
        'Authentication required',
      );
    }

    if (
      user.platformRole !== PlatformRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Admin access required',
      );
    }

    return true;
  }
}
