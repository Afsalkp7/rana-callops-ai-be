
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';

import { Types } from 'mongoose';
import type { Model } from 'mongoose';

import {
  WebhookDelivery,
} from './schemas/webhook-delivery.schema.js';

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
          .sort({ createdAt: -1, _id: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean()
          .exec(),

        this.deliveryModel
          .countDocuments(filter)
          .exec(),
      ]);

    return {
      message: 'Deliveries retrieved successfully',

      data: deliveries.map((delivery) => ({
        id: delivery._id.toString(),
        deliveryId: delivery.deliveryId,
        callId: delivery.callId.toString(),
        eventType: delivery.eventType,
        targetUrl: delivery.targetUrl,
        status: delivery.status,
        attempts: delivery.attempts,
        maxAttempts: delivery.maxAttempts,
        nextAttemptAt: delivery.nextAttemptAt,
        lastAttemptAt: delivery.lastAttemptAt,
        deliveredAt: delivery.deliveredAt,
        deadLetteredAt: delivery.deadLetteredAt,
        lastError: delivery.lastError,
        lastHttpStatus: delivery.lastHttpStatus,
        replayCount: delivery.replayCount,
        createdAt: delivery.createdAt,
        updatedAt: delivery.updatedAt,
      })),

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
      },
    };
  }
}
