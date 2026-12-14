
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
  WorkspaceRole,
} from '../enums/workspace-role.enum.js';

import {
  MembershipStatus,
} from '../enums/membership-status.enum.js';

export type WorkspaceMemberDocument =
  HydratedDocument<WorkspaceMember>;

@Schema({
  collection: 'workspace_members',
  timestamps: true,
  strict: true,
  minimize: false,
})
export class WorkspaceMember {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
  })
  userId!: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Workspace',
    required: true,
  })
  workspaceId!: Types.ObjectId;

  @Prop({
    type: String,
    enum: WorkspaceRole,
    required: true,
  })
  role!: WorkspaceRole;

  @Prop({
    type: String,
    enum: MembershipStatus,
    default: MembershipStatus.ACTIVE,
  })
  status!: MembershipStatus;

  @Prop({
    type: Date,
    default: Date.now,
  })
  joinedAt!: Date;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
  })
  addedBy!: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    default: null,
  })
  updatedBy!: Types.ObjectId | null;

  @Prop({
    type: MongooseSchema.Types.Mixed,
    default: () => ({}),
  })
  metadata!: Record<string, unknown>;

  @Prop({
    type: Number,
    default: 1,
  })
  schemaVersion!: number;

  @Prop({
    type: Date,
    default: null,
  })
  deletedAt!: Date | null;

  createdAt!: Date;

  updatedAt!: Date;
}

export const WorkspaceMemberSchema =
  SchemaFactory.createForClass(WorkspaceMember);

// Prevent duplicate memberships
WorkspaceMemberSchema.index(
  {
    userId: 1,
    workspaceId: 1,
  },
  {
    unique: true,
  },
);

// Optimize workspace member queries
WorkspaceMemberSchema.index({
  workspaceId: 1,
  status: 1,
});
