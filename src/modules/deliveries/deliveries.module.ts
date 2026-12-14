import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  WebhookDelivery,
  WebhookDeliverySchema,
} from './schemas/webhook-delivery.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: WebhookDelivery.name,
        schema: WebhookDeliverySchema,
      },
    ]),
  ],
  exports: [MongooseModule],
})
export class DeliveriesModule {}