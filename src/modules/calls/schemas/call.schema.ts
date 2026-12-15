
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

export type CallDocument = HydratedDocument<Call>;

@Schema({
  collection: 'calls',
  timestamps: true,
  strict: true,
  minimize: false,
})
export class Call {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Workspace',
    required: true,
  })
  workspaceId!: Types.ObjectId;

  @Prop({ required: true, trim: true })
  provider!: string;

  @Prop({ required: true, trim: true })
  externalCallId!: string;

  @Prop({ required: true, trim: true })
  providerEventId!: string;

  @Prop({
    type: String,
    enum: ['inbound', 'outbound'],
    required: true,
  })
  direction!: string;

  @Prop({ trim: true })
  from?: string;

  @Prop({ trim: true })
  to?: string;

  @Prop({
    type: String,
    default: 'completed',
  })
  status!: string;

  @Prop({
    type: Number,
    required: true,
    min: 0,
  })
  durationSeconds!: number;

  @Prop({ type: Date, required: true })
  startedAt!: Date;

  @Prop({ type: Date, required: true })
  completedAt!: Date;

  @Prop({
    type: Date,
    default: Date.now,
  })
  receivedAt!: Date;

  @Prop({
    type: MongooseSchema.Types.Mixed,
    default: () => ({}),
  })
  metadata!: Record<string, unknown>;

  @Prop({ type: Number, default: 1 })
  schemaVersion!: number;

  createdAt!: Date;
  updatedAt!: Date;
}

export const CallSchema =
  SchemaFactory.createForClass(Call);

CallSchema.index(
  {
    workspaceId: 1,
    provider: 1,
    externalCallId: 1,
  },
  { unique: true },
);

CallSchema.index({
  workspaceId: 1,
  completedAt: -1,
  _id: -1,
});
