
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';

import { Types } from 'mongoose';
import type { Model } from 'mongoose';

import {
  WebhookDelivery,
} from './schemas/webhook-delivery.schema.js';

import {
  DeliveryStatus,
} from './enums/delivery-status.enum.js';

import type {
  ListDeliveriesDto,
} from './dto/list-deliveries.dto.js';

@Injectable()
export class DeliveriesService {
  constructor(
    @InjectModel(WebhookDelivery.name)
    private readonly deliveryModel:
      Model<WebhookDelivery>,
  ) {}

  // Common safe response mapper

  private toDeliveryResponse(
    delivery: WebhookDelivery & {
      _id: Types.ObjectId;
    },
    includePayload = false,
  ) {
    return {
      id: delivery._id.toString(),
      workspaceId:
        delivery.workspaceId.toString(),

      deliveryId: delivery.deliveryId,
      callId: delivery.callId.toString(),
      eventType: delivery.eventType,
      targetUrl: delivery.targetUrl,

      status: delivery.status,

      attempts: delivery.attempts,
      maxAttempts: delivery.maxAttempts,

      backoffDelayMs:
        delivery.backoffDelayMs,

      timeoutMs: delivery.timeoutMs,

      nextAttemptAt:
        delivery.nextAttemptAt,

      lastAttemptAt:
        delivery.lastAttemptAt,

      deliveredAt: delivery.deliveredAt,

      deadLetteredAt:
        delivery.deadLetteredAt,

      lastError: delivery.lastError,

      lastHttpStatus:
        delivery.lastHttpStatus,

      replayCount: delivery.replayCount,

      generation: delivery.generation,

      lastReplayedAt:
        delivery.lastReplayedAt,

      createdAt: delivery.createdAt,
      updatedAt: delivery.updatedAt,

      ...(includePayload
        ? { payload: delivery.payload }
        : {}),
    };
  }

  // API-13: List deliveries

  async findAll(
    workspaceId: string,
    dto: ListDeliveriesDto,
  ) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;

    const filter: Record<string, unknown> = {
      workspaceId:
        new Types.ObjectId(workspaceId),
    };

    if (dto.status) {
      filter.status = dto.status;
    }

    const [deliveries, total] =
      await Promise.all([
        this.deliveryModel
          .find(filter)
          .select('-payload -leaseToken')
          .sort({
            createdAt: -1,
            _id: -1,
          })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean()
          .exec(),

        this.deliveryModel
          .countDocuments(filter)
          .exec(),
      ]);

    return {
      message:
        'Deliveries retrieved successfully',

      data: deliveries.map(
        (delivery) =>
          this.toDeliveryResponse(delivery),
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

  // API-14: Get delivery details

  async findOne(
    workspaceId: string,
    id: string,
  ) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException(
        'Delivery not found',
      );
    }

    const delivery =
      await this.deliveryModel
        .findOne({
          _id: new Types.ObjectId(id),

          workspaceId:
            new Types.ObjectId(workspaceId),
        })
        .select('-leaseToken')
        .lean()
        .exec();

    if (!delivery) {
      throw new NotFoundException(
        'Delivery not found',
      );
    }

    return {
      message:
        'Delivery retrieved successfully',

      data: this.toDeliveryResponse(
        delivery,
        true,
      ),
    };
  }

  // API-15: Dead letter list

  async findDeadLetters(
    workspaceId: string,
    dto: ListDeliveriesDto,
  ) {
    const result = await this.findAll(
      workspaceId,
      {
        ...dto,
        status: DeliveryStatus.DEAD_LETTER,
      },
    );

    return {
      ...result,
      message:
        'Dead letter deliveries retrieved',
    };
  }

  // API-16: Manual replay

  async replay(
    workspaceId: string,
    id: string,
  ) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException(
        'Delivery not found',
      );
    }

    const identity = {
      _id: new Types.ObjectId(id),

      workspaceId:
        new Types.ObjectId(workspaceId),
    };

    const now = new Date();

    // Atomic conditional update.
    // Only dead-letter records are eligible.

    const delivery =
      await this.deliveryModel
        .findOneAndUpdate(
          {
            ...identity,

            status:
              DeliveryStatus.DEAD_LETTER,
          },
          {
            $set: {
              status:
                DeliveryStatus.PENDING,

              attempts: 0,

              nextAttemptAt: now,

              lastAttemptAt: null,
              deliveredAt: null,
              deadLetteredAt: null,

              lastError: null,
              lastHttpStatus: null,

              leaseUntil: null,
              leaseToken: null,

              lastReplayedAt: now,
            },

            $inc: {
              replayCount: 1,
              generation: 1,
            },
          },
          {
            returnDocument: 'after',
            runValidators: true,
          },
        )
        .select('-leaseToken')
        .exec();

    if (!delivery) {
      const existing =
        await this.deliveryModel
          .findOne(identity)
          .select('status')
          .lean()
          .exec();

      if (!existing) {
        throw new NotFoundException(
          'Delivery not found',
        );
      }

      throw new ConflictException(
        `Cannot replay delivery with status: ${existing.status}`,
      );
    }

    return {
      message:
        'Webhook delivery scheduled for replay',

      data: this.toDeliveryResponse(
        delivery,
      ),
    };
  }
}
