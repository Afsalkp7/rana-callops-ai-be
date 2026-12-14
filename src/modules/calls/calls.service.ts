
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  ServiceUnavailableException,
  OnApplicationBootstrap,
} from '@nestjs/common';

import {
  InjectModel,
  InjectConnection,
} from '@nestjs/mongoose';

import { Types } from 'mongoose';

import type {
  Model,
  Connection,
} from 'mongoose';

import { randomUUID } from 'node:crypto';

import { Call } from './schemas/call.schema.js';

import {
  Usage,
} from '../usage/schemas/usage.schema.js';

import {
  WebhookDelivery,
} from '../deliveries/schemas/webhook-delivery.schema.js';

import {
  DeliveryStatus,
} from '../deliveries/enums/delivery-status.enum.js';

import {
  Workspace,
} from '../workspaces/schemas/workspace.schema.js';

import {
  WorkspaceStatus,
} from '../workspaces/enums/workspace-status.enum.js';

import {
  validateMetadata,
} from '../../common/utils/metadata.util.js';

import type {
  CallCompletedDto,
} from '../webhooks/dto/call-completed.dto.js';

import type {
  ListCallsDto,
} from './dto/list-calls.dto.js';

@Injectable()
export class CallsService
  implements OnApplicationBootstrap
{
  constructor(
    @InjectModel(Call.name)
    private readonly callModel: Model<Call>,

    @InjectModel(Usage.name)
    private readonly usageModel: Model<Usage>,

    @InjectModel(WebhookDelivery.name)
    private readonly deliveryModel:
      Model<WebhookDelivery>,

    @InjectModel(Workspace.name)
    private readonly workspaceModel:
      Model<Workspace>,

    @InjectConnection()
    private readonly connection: Connection,
  ) {}

  async onApplicationBootstrap() {
    // Ensure collections and unique indexes exist
    // before accepting provider events.

    await Promise.all([
      this.callModel.createCollection(),
      this.usageModel.createCollection(),
      this.deliveryModel.createCollection(),
    ]);

    await Promise.all([
      this.callModel.createIndexes(),
      this.usageModel.createIndexes(),
      this.deliveryModel.createIndexes(),
    ]);
  }

  private toCallResponse(
    call: Call & { _id: Types.ObjectId },
  ) {
    return {
      id: call._id.toString(),
      workspaceId: call.workspaceId.toString(),
      provider: call.provider,
      externalCallId: call.externalCallId,
      providerEventId: call.providerEventId,
      direction: call.direction,
      from: call.from,
      to: call.to,
      status: call.status,
      durationSeconds: call.durationSeconds,
      startedAt: call.startedAt,
      completedAt: call.completedAt,
      receivedAt: call.receivedAt,
      metadata: call.metadata,
      createdAt: call.createdAt,
    };
  }

  private isDuplicateKey(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    );
  }

  private duplicateResponse(
    call: Call & { _id: Types.ObjectId },
  ) {
    return {
      message: 'Call already processed',
      duplicate: true,
      data: this.toCallResponse(call),
    };
  }

  async processCompletedCall(
    dto: CallCompletedDto,
    workspaceId: string,
    provider: string,
  ) {
    validateMetadata(dto.metadata);

    // Require explicit timezone information.

    const timezonePattern =
      /(?:Z|[+-]\d{2}:\d{2})$/i;

    if (
      !timezonePattern.test(dto.startedAt) ||
      !timezonePattern.test(dto.completedAt)
    ) {
      throw new BadRequestException(
        'Timestamps must include a timezone',
      );
    }

    const startedAt = new Date(dto.startedAt);
    const completedAt = new Date(dto.completedAt);

    if (
      Number.isNaN(startedAt.getTime()) ||
      Number.isNaN(completedAt.getTime()) ||
      completedAt.getTime() < startedAt.getTime()
    ) {
      throw new BadRequestException(
        'Invalid call timestamps',
      );
    }

    const workspaceObjectId =
      new Types.ObjectId(workspaceId);

    const identity = {
      workspaceId: workspaceObjectId,
      provider,
      externalCallId: dto.callId,
    };

    // Fast path for already committed calls.

    const existing =
      await this.callModel.findOne(identity).exec();

    if (existing) {
      return this.duplicateResponse(existing);
    }

    const usageDate =
      completedAt.toISOString().slice(0, 10);

    // Keep identifiers stable across transaction retries.

    const callObjectId = new Types.ObjectId();
    const deliveryId = randomUUID();
    const receivedAt = new Date();

    const maxConflictRetries = 5;

    for (
      let attempt = 0;
      attempt < maxConflictRetries;
      attempt++
    ) {
      const session =
        await this.connection.startSession();

      try {
        const result =
          await session.withTransaction(
            async () => {
              const duplicate =
                await this.callModel
                  .findOne(identity)
                  .session(session)
                  .exec();

              if (duplicate) {
                return this.duplicateResponse(
                  duplicate,
                );
              }

              const workspace =
                await this.workspaceModel
                  .findOne({
                    _id: workspaceObjectId,
                    status: WorkspaceStatus.ACTIVE,
                    deletedAt: null,
                  })
                  .session(session)
                  .exec();

              if (!workspace) {
                throw new UnauthorizedException(
                  'Workspace is not available',
                );
              }

              // 1. Store the completed call.

              const call = new this.callModel({
                _id: callObjectId,
                ...identity,
                providerEventId: dto.eventId,
                direction: dto.direction,
                from: dto.from,
                to: dto.to,
                status: 'completed',
                durationSeconds:
                  dto.durationSeconds,
                startedAt,
                completedAt,
                receivedAt,
                metadata: dto.metadata ?? {},
              });

              await call.save({ session });

              // 2. Increment daily usage atomically.

              await this.usageModel.updateOne(
                {
                  workspaceId: workspaceObjectId,
                  date: usageDate,
                },
                {
                  $setOnInsert: {
                    workspaceId: workspaceObjectId,
                    date: usageDate,
                  },
                  $inc: {
                    totalCalls: 1,
                    totalDurationSeconds:
                      dto.durationSeconds,
                    inboundCalls:
                      dto.direction === 'inbound'
                        ? 1
                        : 0,
                    outboundCalls:
                      dto.direction === 'outbound'
                        ? 1
                        : 0,
                  },
                },
                {
                  upsert: true,
                  session,
                  setDefaultsOnInsert: false,
                },
              );

              // 3. Create a durable outbox record.

              const webhookEnabled =
                workspace.webhook.enabled;

              const delivery =
                new this.deliveryModel({
                  workspaceId: workspaceObjectId,
                  callId: callObjectId,
                  deliveryId,
                  eventType: 'call.completed',
                  targetUrl: workspace.webhook.url,

                  payload: {
                    eventId: deliveryId,
                    eventType: 'call.completed',
                    workspaceId,
                    occurredAt:
                      completedAt.toISOString(),

                    data: {
                      id: callObjectId.toString(),
                      callId: dto.callId,
                      provider,
                      direction: dto.direction,
                      from: dto.from,
                      to: dto.to,
                      status: 'completed',
                      durationSeconds:
                        dto.durationSeconds,
                      startedAt:
                        startedAt.toISOString(),
                      completedAt:
                        completedAt.toISOString(),
                      metadata: dto.metadata ?? {},
                    },
                  },

                  status: webhookEnabled
                    ? DeliveryStatus.PENDING
                    : DeliveryStatus.SKIPPED,

                  attempts: 0,
                  maxAttempts:
                    workspace.webhook.maxAttempts,
                  backoffDelayMs:
                    workspace.webhook.backoffDelayMs,
                  timeoutMs:
                    workspace.webhook.timeoutMs,

                  nextAttemptAt: webhookEnabled
                    ? receivedAt
                    : null,
                });

              await delivery.save({ session });

              return {
                message:
                  'Call processed successfully',
                duplicate: false,
                data: this.toCallResponse(call),
                delivery: {
                  id: deliveryId,
                  status: delivery.status,
                },
              };
            },
            {
              readPreference: 'primary',
              readConcern: { level: 'snapshot' },
              writeConcern: { w: 'majority' },
            },
          );

        return result;
      } catch (error) {
        if (!this.isDuplicateKey(error)) {
          throw error;
        }

        // Concurrent duplicate call insertion:
        // verify that the original call exists.

        const committedCall =
          await this.callModel
            .findOne(identity)
            .exec();

        if (committedCall) {
          return this.duplicateResponse(
            committedCall,
          );
        }

        // Another call may have concurrently created
        // the same daily usage bucket.
        // Retry the entire transaction.

        if (attempt === maxConflictRetries - 1) {
          throw new ServiceUnavailableException(
            'Temporary processing conflict. Retry event.',
          );
        }
      } finally {
        await session.endSession();
      }

      await new Promise<void>((resolve) =>
        setTimeout(
          resolve,
          20 * (attempt + 1) +
            Math.floor(Math.random() * 20),
        ),
      );
    }

    throw new ServiceUnavailableException(
      'Call processing temporarily unavailable',
    );
  }

  async findAll(
    workspaceId: string,
    dto: ListCallsDto,
  ) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;

    const filter: Record<string, unknown> = {
      workspaceId: new Types.ObjectId(workspaceId),
    };

    if (dto.direction) {
      filter.direction = dto.direction;
    }

    if (dto.search?.trim()) {
      const search = dto.search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      filter.$or = [
        {
          externalCallId: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          from: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          to: {
            $regex: search,
            $options: 'i',
          },
        },
      ];
    }

    if (dto.fromDate || dto.toDate) {
      const range: Record<string, Date> = {};

      if (dto.fromDate) {
        range.$gte = new Date(dto.fromDate);
      }

      if (dto.toDate) {
        range.$lte = new Date(dto.toDate);
      }

      if (
        range.$gte &&
        range.$lte &&
        range.$gte > range.$lte
      ) {
        throw new BadRequestException(
          'Invalid date range',
        );
      }

      filter.completedAt = range;
    }

    const [calls, total] = await Promise.all([
      this.callModel
        .find(filter)
        .sort({
          completedAt: -1,
          _id: -1,
        })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),

      this.callModel
        .countDocuments(filter)
        .exec(),
    ]);

    return {
      message: 'Calls retrieved successfully',

      data: calls.map((call) =>
        this.toCallResponse(call),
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
    callId: string,
  ) {
    if (!Types.ObjectId.isValid(callId)) {
      throw new BadRequestException(
        'Invalid call ID',
      );
    }

    const call =
      await this.callModel.findOne({
        _id: new Types.ObjectId(callId),
        workspaceId:
          new Types.ObjectId(workspaceId),
      }).exec();

    if (!call) {
      throw new NotFoundException(
        'Call not found',
      );
    }

    return {
      message: 'Call retrieved successfully',
      data: this.toCallResponse(call),
    };
  }
}
