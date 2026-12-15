
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import type {
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';

import type { Model } from 'mongoose';

import {
  Workspace,
} from '../../workspaces/schemas/workspace.schema.js';

import {
  WorkspaceStatus,
} from '../../workspaces/enums/workspace-status.enum.js';

import {
  hashCredential,
} from '../../../common/utils/credentials.util.js';

import type {
  ProviderRequest,
} from '../interfaces/provider-request.interface.js';

@Injectable()
export class ProviderKeyGuard
  implements CanActivate
{
  constructor(
    @InjectModel(Workspace.name)
    private readonly workspaceModel: Model<Workspace>,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<ProviderRequest>();

    const providerKey =
      request.headers['x-provider-key'];

    if (
      typeof providerKey !== 'string' ||
      !/^co_provider_[a-f0-9]{64}$/.test(providerKey)
    ) {
      throw new UnauthorizedException(
        'Invalid provider credentials',
      );
    }

    const workspace =
      await this.workspaceModel.findOne({
        providerKeyHash:
          hashCredential(providerKey),
        status: WorkspaceStatus.ACTIVE,
        deletedAt: null,
      })
      .select('_id')
      .lean()
      .exec();

    if (!workspace) {
      throw new UnauthorizedException(
        'Invalid provider credentials',
      );
    }

    request.providerAccess = {
      workspaceId: workspace._id.toString(),
      provider: 'generic-provider',
    };

    return true;
  }
}
