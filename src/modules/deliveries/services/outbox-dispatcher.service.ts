
import {
  Injectable,
  Logger,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';

import { InjectModel } from '@nestjs/mongoose';
import { InjectQueue } from '@nestjs/bullmq';

import type { Model } from 'mongoose';
import type { Queue } from 'bullmq';

import {
  WebhookDelivery,
} from '../schemas/webhook-delivery.schema.js';

import {
  DeliveryStatus,
} from '../enums/delivery-status.enum.js';

import {
  WEBHOOK_QUEUE,
  WEBHOOK_JOB,
} from '../constants/delivery-queue.constant.js';

import type {
  WebhookJobData,
} from '../constants/delivery-queue.constant.js';

@Injectable()
export class OutboxDispatcherService {
  private readonly logger = new Logger(
    OutboxDispatcherService.name,
  );

  private running = false;

  constructor(
    @InjectModel(WebhookDelivery.name)
    private readonly deliveryModel:
      Model<WebhookDelivery>,

    @InjectQueue(WEBHOOK_QUEUE)
    private readonly queue:
      Queue<WebhookJobData>,

    private readonly configService:
      ConfigService,
  ) {}

  @Interval(5000)
  async dispatch() {
    if (
      this.running ||
      this.configService.get(
        'WEBHOOK_WORKER_ENABLED',
      ) === 'false'
    ) {
      return;
    }

    this.running = true;

    try {
      const now = new Date();

      // Recover expired processing leases.
      // If the attempt budget is exhausted,
      // move the delivery to dead letter.

      await this.deliveryModel.updateMany(
        {
          status: DeliveryStatus.PROCESSING,
          leaseUntil: { $lte: now },

          $expr: {
            $gte: [
              '$attempts',
              '$maxAttempts',
            ],
          },
        },
        {
          $set: {
            status: DeliveryStatus.DEAD_LETTER,
            deadLetteredAt: now,
            nextAttemptAt: null,
            leaseUntil: null,
            leaseToken: null,
            lastError:
              'Worker interrupted; outcome unknown',
          },
        },
      );

      await this.deliveryModel.updateMany(
        {
          status: DeliveryStatus.PROCESSING,
          leaseUntil: { $lte: now },

          $expr: {
            $lt: [
              '$attempts',
              '$maxAttempts',
            ],
          },
        },
        {
          $set: {
            status: DeliveryStatus.RETRYING,
            nextAttemptAt: now,
            leaseUntil: null,
            leaseToken: null,
            lastError:
              'Worker interrupted; retry scheduled',
          },
        },
      );

      const deliveries =
        await this.deliveryModel.find({
          status: {
            $in: [
              DeliveryStatus.PENDING,
              DeliveryStatus.RETRYING,
              DeliveryStatus.QUEUED,
            ],
          },

          nextAttemptAt: { $lte: now },

          $expr: {
            $lt: [
              '$attempts',
              '$maxAttempts',
            ],
          },
        })
        .select(
          '_id deliveryId generation attempts',
        )
        .sort({ nextAttemptAt: 1 })
        .limit(100)
        .lean()
        .exec();

      for (const delivery of deliveries) {
        const jobId = [
          delivery.deliveryId,
          delivery.generation,
          delivery.attempts + 1,
        ].join('-');

        await this.queue.add(
          WEBHOOK_JOB,
          {
            deliveryId:
              delivery._id.toString(),
            generation: delivery.generation,
            attempt: delivery.attempts + 1,
          },
          {
            jobId,
            attempts: 1,
            removeOnComplete: true,
            removeOnFail: true,
          },
        );
      }
    } catch {
      this.logger.error(
        'Outbox dispatch failed; will retry',
      );
    } finally {
      this.running = false;
    }
  }
}
