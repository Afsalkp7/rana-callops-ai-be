
import {
  Injectable,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';


import {
  InjectModel,
  InjectConnection,
} from '@nestjs/mongoose';

import { ConfigService } from '@nestjs/config';

import { Types } from 'mongoose';

import type {
  Model,
  Connection,
} from 'mongoose';

import {
  Workspace,
} from './schemas/workspace.schema.js';

import {
  WorkspaceStatus,
} from './enums/workspace-status.enum.js';

import {
  User,
} from '../users/schemas/user.schema.js';

import {
  UserStatus,
} from '../users/enums/user-status.enum.js';

import {
  PlatformRole,
} from '../users/enums/platform-role.enum.js';

import {
  WorkspaceMember,
} from '../workspace-members/schemas/workspace-member.schema.js';

import {
  WorkspaceRole,
} from '../workspace-members/enums/workspace-role.enum.js';

import {
  MembershipStatus,
} from '../workspace-members/enums/membership-status.enum.js';

import {
  PasswordService,
} from '../auth/services/password.service.js';

import type {
  CreateWorkspaceDto,
} from './dto/create-workspace.dto.js';

import {
  generateApiKey,
  generateProviderKey,
  generateWebhookSecret,
  hashCredential,
  encryptSecret,
} from '../../common/utils/credentials.util.js';

import {
  validateMetadata,
} from '../../common/utils/metadata.util.js';

import { NotFoundException } from '@nestjs/common';

import type {
  AuthenticatedUser,
} from '../auth/interfaces/authenticated-user.interface.js';

import type {
  ListWorkspacesDto,
} from './dto/list-workspaces.dto.js';

import type {
  UpdateWebhookDto,
} from './dto/update-webhook.dto.js';

import {
  validateWebhookUrl,
} from '../../common/utils/webhook-url.util.js';

@Injectable()
export class WorkspacesService {
  constructor(
    @InjectModel(Workspace.name)
    private readonly workspaceModel: Model<Workspace>,

    @InjectModel(User.name)
    private readonly userModel: Model<User>,

    @InjectModel(WorkspaceMember.name)
    private readonly memberModel: Model<WorkspaceMember>,

    @InjectConnection()
    private readonly connection: Connection,

    private readonly passwordService: PasswordService,

    private readonly configService: ConfigService,
  ) {}

  async create(
    dto: CreateWorkspaceDto,
    adminId: string,
  ) {
    const webhookUrl = validateWebhookUrl(
        dto.webhook.url,
    );
    validateMetadata(dto.metadata);

    if (
      Buffer.byteLength(
        dto.owner.password,
        'utf8',
      ) > 72
    ) {
      throw new BadRequestException(
        'Password cannot exceed 72 bytes',
      );
    }

    const workspaceName = dto.name.trim();
    const ownerFirstName = dto.owner.firstName.trim();

    if (!workspaceName || !ownerFirstName) {
      throw new BadRequestException(
        'Workspace and owner names are required',
      );
    }

    const email =
      dto.owner.email.trim().toLowerCase();

    const slug =
      dto.slug.trim().toLowerCase();

    const createdBy =
      new Types.ObjectId(adminId);

    const passwordHash =
      await this.passwordService.hash(
        dto.owner.password,
      );

    const apiKey = generateApiKey();
    const providerKey = generateProviderKey();
    const webhookSecret = generateWebhookSecret();

    const encryptionKey =
      this.configService.getOrThrow<string>(
        'WEBHOOK_ENCRYPTION_KEY',
      );

    const secretEncrypted = encryptSecret(
      webhookSecret,
      encryptionKey,
    );

    // Ensure models and indexes are initialized.
    await Promise.all([
      this.userModel.init(),
      this.workspaceModel.init(),
      this.memberModel.init(),
    ]);

    const session =
      await this.connection.startSession();

    try {
      const result = await session.withTransaction(
        async () => {
          const existingUser =
            await this.userModel
              .exists({ email })
              .session(session);

          if (existingUser) {
            throw new ConflictException(
              'Owner email already exists',
            );
          }

          const existingWorkspace =
            await this.workspaceModel
              .exists({ slug })
              .session(session);

          if (existingWorkspace) {
            throw new ConflictException(
              'Workspace slug already exists',
            );
          }

          // 1. Create customer account
          const [owner] =
            await this.userModel.create(
              [
                {
                  firstName: ownerFirstName,
                  lastName: dto.owner.lastName,
                  email,
                  phone: dto.owner.phone,
                  passwordHash,

                  platformRole:
                    PlatformRole.CUSTOMER,

                  status: UserStatus.ACTIVE,

                  passwordChangedAt: new Date(),
                  mustChangePassword: false,
                  createdBy,
                },
              ],
              { session },
            );

          // 2. Create workspace
          const [workspace] =
            await this.workspaceModel.create(
              [
                {
                  name: workspaceName,
                  slug,
                  description: dto.description,

                  status: WorkspaceStatus.ACTIVE,

                  organization: dto.organization,
                  contact: dto.contact,
                  address: dto.address,
                  settings: dto.settings,
                  metadata: dto.metadata ?? {},

                  apiKeyHash:
                    hashCredential(apiKey),

                  providerKeyHash:
                    hashCredential(providerKey),

                  webhook: {
                    url: webhookUrl,
                    enabled: dto.webhook.enabled ?? true,
                    maxAttempts: dto.webhook.maxAttempts ?? 5,
                    backoffDelayMs: dto.webhook.backoffDelayMs ?? 2000,
                    timeoutMs: dto.webhook.timeoutMs ?? 5000,
                    secretEncrypted,
                    updatedAt: new Date(),
                  },

                  createdBy,
                },
              ],
              { session },
            );

          // 3. Create owner membership
          await this.memberModel.create(
            [
              {
                userId: owner._id,
                workspaceId: workspace._id,

                role: WorkspaceRole.OWNER,

                status: MembershipStatus.ACTIVE,

                addedBy: createdBy,
              },
            ],
            { session },
          );

          // Explicitly return safe fields only.
          return {
            workspace: {
              id: workspace._id.toString(),
              name: workspace.name,
              slug: workspace.slug,
              status: workspace.status,

              organization: workspace.organization,
              contact: workspace.contact,
              address: workspace.address,
              settings: workspace.settings,

              webhook: {
                url: workspace.webhook.url,
                enabled: workspace.webhook.enabled,
                maxAttempts:
                  workspace.webhook.maxAttempts,
                backoffDelayMs:
                  workspace.webhook.backoffDelayMs,
                timeoutMs:
                  workspace.webhook.timeoutMs,
              },

              createdAt: workspace.createdAt,
              updatedAt: workspace.updatedAt,
            },

            owner: {
              id: owner._id.toString(),
              firstName: owner.firstName,
              lastName: owner.lastName,
              email: owner.email,
              platformRole: owner.platformRole,
              workspaceRole: WorkspaceRole.OWNER,
            },
          };
        },
      );

      return {
        message: 'Workspace created successfully',

        data: result,

        credentials: {
          apiKey,
          providerKey,
          webhookSecret,
        },
      };
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictException(
          'Workspace or owner already exists',
        );
      }

      throw error;
    } finally {
      await session.endSession();
    }
  }


private toWorkspaceResponse(
  workspace: Workspace & { _id: Types.ObjectId },
) {
  return {
    id: workspace._id.toString(),
    name: workspace.name,
    slug: workspace.slug,
    description: workspace.description,
    status: workspace.status,

    organization: workspace.organization,
    contact: workspace.contact,
    address: workspace.address,
    settings: workspace.settings,
    metadata: workspace.metadata,

    webhook: {
      url: workspace.webhook.url,
      enabled: workspace.webhook.enabled,
      maxAttempts: workspace.webhook.maxAttempts,
      backoffDelayMs:
        workspace.webhook.backoffDelayMs,
      timeoutMs: workspace.webhook.timeoutMs,
      updatedAt: workspace.webhook.updatedAt,
    },

    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
  };
}


async findAll(
  dto: ListWorkspacesDto,
  user: AuthenticatedUser,
) {
  const page = dto.page ?? 1;
  const limit = dto.limit ?? 10;

  const filter: Record<string, unknown> = {
    deletedAt: null,
  };

  if (user.platformRole !== PlatformRole.ADMIN) {
    const memberships =
      await this.memberModel.find({
        userId: user.id,
        status: MembershipStatus.ACTIVE,
        deletedAt: null,
      })
      .select('workspaceId')
      .lean()
      .exec();

    filter._id = {
      $in: memberships.map(
        (member) => member.workspaceId,
      ),
    };

    filter.status = WorkspaceStatus.ACTIVE;
  }

  if (dto.search?.trim()) {
    const escapedSearch = dto.search
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    filter.$or = [
      {
        name: {
          $regex: escapedSearch,
          $options: 'i',
        },
      },
      {
        slug: {
          $regex: escapedSearch,
          $options: 'i',
        },
      },
    ];
  }

  const [workspaces, total] = await Promise.all([
    this.workspaceModel
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .exec(),

    this.workspaceModel
      .countDocuments(filter)
      .exec(),
  ]);

  return {
    message: 'Workspaces retrieved successfully',

    data: workspaces.map(
      (workspace) =>
        this.toWorkspaceResponse(workspace),
    ),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
    },
  };
}



async findOne(
  workspaceId: string,
  user: AuthenticatedUser,
) {
  const workspace =
    await this.workspaceModel.findOne({
      _id: workspaceId,
      deletedAt: null,

      ...(user.platformRole === PlatformRole.ADMIN
        ? {}
        : { status: WorkspaceStatus.ACTIVE }),
    }).exec();

  if (!workspace) {
    throw new NotFoundException(
      'Workspace not found',
    );
  }

  return {
    message: 'Workspace retrieved successfully',
    data: this.toWorkspaceResponse(workspace),
  };
}



async updateWebhook(
  workspaceId: string,
  dto: UpdateWebhookDto,
  user: AuthenticatedUser,
) {
  const updates: Record<string, unknown> = {};

 if (dto.url !== undefined) {
  updates['webhook.url'] = validateWebhookUrl(
    dto.url,
  );
}

  if (dto.enabled !== undefined) {
    updates['webhook.enabled'] = dto.enabled;
  }

  if (dto.maxAttempts !== undefined) {
    updates['webhook.maxAttempts'] =
      dto.maxAttempts;
  }

  if (dto.backoffDelayMs !== undefined) {
    updates['webhook.backoffDelayMs'] =
      dto.backoffDelayMs;
  }

  if (dto.timeoutMs !== undefined) {
    updates['webhook.timeoutMs'] =
      dto.timeoutMs;
  }

  if (Object.keys(updates).length === 0) {
    throw new BadRequestException(
      'At least one webhook field is required',
    );
  }

  updates['webhook.updatedAt'] = new Date();

  updates.updatedBy = new Types.ObjectId(
    user.id,
  );

  const workspace =
    await this.workspaceModel.findOneAndUpdate(
      {
        _id: workspaceId,
        deletedAt: null,

        ...(user.platformRole === PlatformRole.ADMIN
          ? {}
          : { status: WorkspaceStatus.ACTIVE }),
      },
      {
        $set: updates,
      },
      {
        returnDocument: 'after',
        runValidators: true,
      },
    ).exec();

  if (!workspace) {
    throw new NotFoundException(
      'Workspace not found',
    );
  }

  return {
    message: 'Webhook configuration updated',
    data: this.toWorkspaceResponse(workspace),
  };
}


}
