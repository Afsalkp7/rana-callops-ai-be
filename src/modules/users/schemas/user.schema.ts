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
  PlatformRole,
} from '../enums/platform-role.enum.js';

import {
  UserStatus,
} from '../enums/user-status.enum.js';

export type UserDocument = HydratedDocument<User>;

@Schema({
  collection: 'users',
  timestamps: true,
  strict: true,
  minimize: false,
})
export class User {
  @Prop({
    required: true,
    trim: true,
    maxlength: 100,
  })
  firstName!: string;

  @Prop({
    trim: true,
    maxlength: 100,
  })
  lastName?: string;

  @Prop({
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254,
  })
  email!: string;

  @Prop({
    required: true,
    select: false,
  })
  passwordHash!: string;

  @Prop({
    trim: true,
    maxlength: 30,
  })
  phone?: string;

  @Prop({
    trim: true,
    maxlength: 2048,
  })
  profileImageUrl?: string;

  @Prop({
    type: String,
    enum: PlatformRole,
    default: PlatformRole.CUSTOMER,
    required: true,
  })
  platformRole!: PlatformRole;

  @Prop({
    type: String,
    enum: UserStatus,
    default: UserStatus.ACTIVE,
  })
  status!: UserStatus;

  @Prop({
    default: false,
  })
  emailVerified!: boolean;

  @Prop({
    type: Date,
    default: null,
  })
  emailVerifiedAt!: Date | null;

  @Prop({
    type: Date,
    default: null,
  })
  lastLoginAt!: Date | null;

  @Prop({
    type: Date,
    default: null,
  })
  passwordChangedAt!: Date | null;

  @Prop({
    default: false,
  })
  mustChangePassword!: boolean;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    default: null,
  })
  createdBy!: Types.ObjectId | null;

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

export const UserSchema =
  SchemaFactory.createForClass(User);

UserSchema.index({
  platformRole: 1,
  status: 1,
});