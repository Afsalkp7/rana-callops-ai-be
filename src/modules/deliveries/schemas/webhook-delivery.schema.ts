
import {
  Prop,
  Schema,
  SchemaFactory,
} from '@nestjs/mongoose';

import {
  Schema as MongooseSchema,
  Types,
} from 'mongoose';

import type { HydratedDocument } from 'mongoose';

import {
  DeliveryStatus,
} from '../enums/delivery-status.enum.js';

export type WebhookDeliveryDocument =
  HydratedDocument<WebhookDelivery>;

@Schema({
  collection: 'webhook_deliveries',
  timestamps: true,
  strict: true,
  minimize: false,
})
export class WebhookDelivery {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Workspace',
    required: true,
  })
  workspaceId!: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Call',
    required: true,
  })
  callId!: Types.ObjectId;

  @Prop({
    required: true,
    unique: true,
  })
  deliveryId!: string;

  @Prop({
    required: true,
    default: 'call.completed',
  })
  eventType!: string;

  @Prop({
    required: true,
  })
  targetUrl!: string;

  @Prop({
    type: MongooseSchema.Types.Mixed,
    required: true,
  })
  payload!: Record<string, unknown>;

  @Prop({
    type: String,
    enum: DeliveryStatus,
    default: DeliveryStatus.PENDING,
  })
  status!: DeliveryStatus;

  @Prop({ type: Number, default: 0 })
  attempts!: number;

  @Prop({ type: Number, default: 5 })
  maxAttempts!: number;

  @Prop({ type: Number, default: 2000 })
  backoffDelayMs!: number;

  @Prop({ type: Number, default: 5000 })
  timeoutMs!: number;

  @Prop({ type: Date, default: Date.now })
  nextAttemptAt!: Date | null;

  @Prop({ type: Date, default: null })
  lastAttemptAt!: Date | null;

  @Prop({ type: Date, default: null })
  deliveredAt!: Date | null;

  @Prop({ type: Date, default: null })
  deadLetteredAt!: Date | null;

  @Prop({ type: String, default: null })
  lastError!: string | null;

  @Prop({ type: Number, default: null })
  lastHttpStatus!: number | null;

  @Prop({ type: Number, default: 0 })
  replayCount!: number;

  @Prop({ type: Number, default: 0 })
  generation!: number;

  @Prop({ type: Date, default: null })
  lastReplayedAt!: Date | null;

  @Prop({ type: Date, default: null })
  leaseUntil!: Date | null;

  @Prop({
    type: String,
    default: null,
    select: false,
  })
  leaseToken!: string | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export const WebhookDeliverySchema =
  SchemaFactory.createForClass(WebhookDelivery);

WebhookDeliverySchema.index(
  {
    workspaceId: 1,
    callId: 1,
    eventType: 1,
  },
  { unique: true },
);

WebhookDeliverySchema.index({
  status: 1,
  nextAttemptAt: 1,
});

WebhookDeliverySchema.index({
  workspaceId: 1,
  status: 1,
  createdAt: -1,
});

WebhookDeliverySchema.index({
  status: 1,
  leaseUntil: 1,
});