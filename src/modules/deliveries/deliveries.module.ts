
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BullModule } from '@nestjs/bullmq';

import {
  WebhookDelivery,
  WebhookDeliverySchema,
} from './schemas/webhook-delivery.schema.js';

import {
  DeliveriesService,
} from './deliveries.service.js';

import {
  DeliveriesController,
} from './deliveries.controller.js';

import {
  OutboxDispatcherService,
} from './services/outbox-dispatcher.service.js';

import {
  WebhookHttpService,
} from './services/webhook-http.service.js';

import {
  WebhookWorker,
} from './workers/webhook.worker.js';

import {
  WEBHOOK_QUEUE,
} from './constants/delivery-queue.constant.js';

import {
  AuthModule,
} from '../auth/auth.module.js';

import {
  WorkspacesModule,
} from '../workspaces/workspaces.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: WebhookDelivery.name,
        schema: WebhookDeliverySchema,
      },
    ]),

    BullModule.registerQueue({
      name: WEBHOOK_QUEUE,
    }),

    AuthModule,
    WorkspacesModule,
  ],

  controllers: [
    DeliveriesController,
  ],

  providers: [
    DeliveriesService,
    OutboxDispatcherService,
    WebhookHttpService,
    WebhookWorker,
  ],

  exports: [
    MongooseModule,
    DeliveriesService,
  ],
})
export class DeliveriesModule {}
