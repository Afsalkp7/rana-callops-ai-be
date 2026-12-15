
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

export type UsageDocument =
  HydratedDocument<Usage>;

@Schema({
  collection: 'usage',
  timestamps: true,
  strict: true,
})
export class Usage {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Workspace',
    required: true,
  })
  workspaceId!: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
  })
  date!: string;

  @Prop({
    type: Number,
    default: 0,
    min: 0,
  })
  totalCalls!: number;

  @Prop({
    type: Number,
    default: 0,
    min: 0,
  })
  totalDurationSeconds!: number;

  @Prop({
    type: Number,
    default: 0,
    min: 0,
  })
  inboundCalls!: number;

  @Prop({
    type: Number,
    default: 0,
    min: 0,
  })
  outboundCalls!: number;

  createdAt!: Date;
  updatedAt!: Date;
}

export const UsageSchema =
  SchemaFactory.createForClass(Usage);

UsageSchema.index(
  {
    workspaceId: 1,
    date: 1,
  },
  { unique: true },
);
