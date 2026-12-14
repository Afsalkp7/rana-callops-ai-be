
import {
  Injectable,
  ForbiddenException,
} from '@nestjs/common';

import type {
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';

import {
  WorkspaceRole,
} from '../../workspace-members/enums/workspace-role.enum.js';

import type {
  WorkspaceRequest,
} from '../interfaces/workspace-request.interface.js';

@Injectable()
export class WorkspaceOwnerGuard implements CanActivate {
  canActivate(
    context: ExecutionContext,
  ): boolean {
    const request = context
      .switchToHttp()
      .getRequest<WorkspaceRequest>();

    const role = request.workspaceAccess?.role;

    if (
      role === 'platform_admin' ||
      role === WorkspaceRole.OWNER
    ) {
      return true;
    }

    throw new ForbiddenException(
      'Workspace owner access required',
    );
  }
}
