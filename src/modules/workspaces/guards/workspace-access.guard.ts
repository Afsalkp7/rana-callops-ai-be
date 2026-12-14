
import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import type {
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';

import { Types } from 'mongoose';
import type { Model } from 'mongoose';

import {
  Workspace,
} from '../schemas/workspace.schema.js';

import {
  WorkspaceStatus,
} from '../enums/workspace-status.enum.js';

import {
  WorkspaceMember,
} from '../../workspace-members/schemas/workspace-member.schema.js';

import {
  MembershipStatus,
} from '../../workspace-members/enums/membership-status.enum.js';

import {
  PlatformRole,
} from '../../users/enums/platform-role.enum.js';

import type {
  WorkspaceRequest,
} from '../interfaces/workspace-request.interface.js';

@Injectable()
export class WorkspaceAccessGuard implements CanActivate {
  constructor(
    @InjectModel(Workspace.name)
    private readonly workspaceModel: Model<Workspace>,

    @InjectModel(WorkspaceMember.name)
    private readonly memberModel: Model<WorkspaceMember>,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<WorkspaceRequest>();

    const user = request.user;

    if (!user) {
      throw new UnauthorizedException(
        'Authentication required',
      );
    }

    const workspaceId =
      request.params.workspaceId ??
      request.params.id;

    if (
      typeof workspaceId !== 'string' ||
      !Types.ObjectId.isValid(workspaceId)
    ) {
      throw new BadRequestException(
        'Invalid workspace ID',
      );
    }

    const isAdmin =
      user.platformRole === PlatformRole.ADMIN;

    const workspace =
      await this.workspaceModel.exists({
        _id: workspaceId,
        deletedAt: null,

        ...(isAdmin
          ? {}
          : { status: WorkspaceStatus.ACTIVE }),
      });

    if (!workspace) {
      throw new NotFoundException(
        'Workspace not found',
      );
    }

    if (isAdmin) {
      request.workspaceAccess = {
        workspaceId,
        role: 'platform_admin',
      };

      return true;
    }

    const membership =
      await this.memberModel.findOne({
        userId: user.id,
        workspaceId,
        status: MembershipStatus.ACTIVE,
        deletedAt: null,
      }).exec();

    if (!membership) {
      throw new NotFoundException(
        'Workspace not found',
      );
    }

    request.workspaceAccess = {
      workspaceId,
      role: membership.role,
    };

    return true;
  }
}
