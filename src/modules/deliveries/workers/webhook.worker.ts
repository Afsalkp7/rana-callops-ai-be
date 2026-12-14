
import { Logger } from '@nestjs/common';

import { ConfigService } from '@nestjs/config';

import {
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';

import { InjectModel } from '@nestjs/mongoose';

import type { Job } from 'bullmq';
import type { Model } from 'mongoose';

import { randomUUID } from 'node:crypto';

import {
  WebhookDelivery,
} from '../schemas/webhook-delivery.schema.js';

import {
  DeliveryStatus,
} from '../enums/delivery-status.enum.js';

import {
  Workspace,
} from '../../workspaces/schemas/workspace.schema.js';

import {
  WorkspaceStatus,
} from '../../workspaces/enums/workspace-status.enum.js';

import {
  WEBHOOK_QUEUE,
} from '../constants/delivery-queue.constant.js';

import type {
  WebhookJobData,
} from '../constants/delivery-queue.constant.js';

import {
  decryptSecret,
} from '../../../common/utils/credentials.util.js';

import {
  createWebhookSignature,
} from '../../../common/utils/webhook-signature.util.js';

import {
  WebhookHttpService,
} from '../services/webhook-http.service.js';

@Processor(WEBHOOK_QUEUE, {
  concurrency: 5,
})
export class WebhookWorker extends WorkerHost {
  private readonly logger = new Logger(
    WebhookWorker.name,
  );

  constructor(
    @InjectModel(WebhookDelivery.name)
    private readonly deliveryModel:
      Model<WebhookDelivery>,

    @InjectModel(Workspace.name)
    private readonly workspaceModel:
      Model<Workspace>,

    private readonly configService:
      ConfigService,

    private readonly httpService:
      WebhookHttpService,
  ) {
    super();
  }

  async process(
    job: Job<WebhookJobData>,
  ): Promise<void> {
    if (
      this.configService.get(
        'WEBHOOK_WORKER_ENABLED',
      ) === 'false'
    ) {
      return;
    }

    const now = new Date();
    const leaseToken = randomUUID();

    // Atomic claim prevents concurrent workers
    // from processing the same attempt.

    const delivery =
      await this.deliveryModel.findOneAndUpdate(
        {
          _id: job.data.deliveryId,

          generation: job.data.generation,

          attempts: job.data.attempt - 1,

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
        },
        {
          $set: {
            status: DeliveryStatus.PROCESSING,
            lastAttemptAt: now,
            leaseToken,
            leaseUntil: new Date(
              now.getTime() + 120000,
            ),
          },

          $inc: {
            attempts: 1,
          },
        },
        {
          returnDocument: 'after',
        },
      ).exec();

    if (!delivery) {
      return;
    }

    // Fence all subsequent updates using
    // the current processing lease.

    const claimFilter = {
      _id: delivery._id,
      generation: delivery.generation,
      status: DeliveryStatus.PROCESSING,
      leaseToken,
    };

    let httpStatus: number | null = null;
    let failure: string | null = null;

    try {
      const workspace =
        await this.workspaceModel.findOne({
          _id: delivery.workspaceId,
          status: WorkspaceStatus.ACTIVE,
          deletedAt: null,
        })
        .select('+webhook.secretEncrypted')
        .exec();

      if (
        !workspace ||
        !workspace.webhook.enabled
      ) {
        await this.deliveryModel.updateOne(
          claimFilter,
          {
            $set: {
              status: DeliveryStatus.SKIPPED,
              lastError:
                'Workspace webhook is disabled',
              nextAttemptAt: null,
              leaseUntil: null,
              leaseToken: null,
            },
          },
        );

        return;
      }

      const secret = decryptSecret(
        workspace.webhook.secretEncrypted,

        this.configService.getOrThrow<string>(
          'WEBHOOK_ENCRYPTION_KEY',
        ),
      );

      const payload = JSON.stringify(
        delivery.payload,
      );

      const timestamp = Math.floor(
        Date.now() / 1000,
      ).toString();

      const signature =
        createWebhookSignature(
          payload,
          timestamp,
          secret,
        );

      httpStatus = await this.httpService.post(
        delivery.targetUrl,
        payload,
        {
          'Content-Type': 'application/json',

          'X-Webhook-Id':
            delivery.deliveryId,

          'X-Webhook-Timestamp':
            timestamp,

          'X-Webhook-Signature':
            signature,

          'X-Webhook-Event':
            delivery.eventType,
        },
        delivery.timeoutMs,
      );

      if (
        httpStatus < 200 ||
        httpStatus >= 300
      ) {
        failure = `HTTP ${httpStatus}`;
      }
    } catch {
      // Avoid storing raw Axios errors:
      // they may contain sensitive headers.

      failure = 'Webhook request failed';
    }

    if (!failure) {
      await this.deliveryModel.updateOne(
        claimFilter,
        {
          $set: {
            status: DeliveryStatus.DELIVERED,
            deliveredAt: new Date(),
            lastHttpStatus: httpStatus,
            lastError: null,
            nextAttemptAt: null,
            leaseUntil: null,
            leaseToken: null,
          },
        },
      );

      this.logger.log(
        `Delivered ${delivery.deliveryId}`,
      );

      return;
    }

    const exhausted =
      delivery.attempts >=
      delivery.maxAttempts;

    const delayMs = Math.min(
      delivery.backoffDelayMs *
        Math.pow(
          2,
          delivery.attempts - 1,
        ),
      3600000,
    );

    await this.deliveryModel.updateOne(
      claimFilter,
      {
        $set: {
          status: exhausted
            ? DeliveryStatus.DEAD_LETTER
            : DeliveryStatus.RETRYING,

          lastError: failure,
          lastHttpStatus: httpStatus,

          nextAttemptAt: exhausted
            ? null
            : new Date(Date.now() + delayMs),

          deadLetteredAt: exhausted
            ? new Date()
            : null,

          leaseUntil: null,
          leaseToken: null,
        },
      },
    );

    this.logger.warn(
      `Delivery ${delivery.deliveryId}: ` +
      `attempt ${delivery.attempts}/` +
      `${delivery.maxAttempts} failed`,
    );
  }
}
