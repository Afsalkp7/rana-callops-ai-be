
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
  WorkspaceStatus,
} from '../enums/workspace-status.enum.js';

export type WorkspaceDocument =
  HydratedDocument<Workspace>;

// Organization Information

@Schema({ _id: false })
export class Organization {
  @Prop({ trim: true })
  legalName?: string;

  @Prop({ trim: true })
  industry?: string;

  @Prop()
  website?: string;

  @Prop()
  companySize?: string;

  @Prop()
  logoUrl?: string;

  @Prop()
  externalId?: string;
}

export const OrganizationSchema =
  SchemaFactory.createForClass(Organization);

// Contact Information

@Schema({ _id: false })
export class Contact {
  @Prop({ trim: true })
  name?: string;

  @Prop({ lowercase: true, trim: true })
  email?: string;

  @Prop({ trim: true })
  phone?: string;

  @Prop({ trim: true })
  designation?: string;
}

export const ContactSchema =
  SchemaFactory.createForClass(Contact);

// Business Address

@Schema({ _id: false })
export class Address {
  @Prop({ trim: true })
  line1?: string;

  @Prop({ trim: true })
  line2?: string;

  @Prop({ trim: true })
  city?: string;

  @Prop({ trim: true })
  state?: string;

  @Prop({ trim: true })
  country?: string;

  @Prop({ trim: true })
  postalCode?: string;
}

export const AddressSchema =
  SchemaFactory.createForClass(Address);

// Webhook Configuration

@Schema({ _id: false })
export class WebhookConfig {
  @Prop({ required: true })
  url!: string;

  @Prop({
    required: true,
    select: false,
  })
  secretEncrypted!: string;

  @Prop({ default: true })
  enabled!: boolean;

  @Prop({
    default: 5,
    min: 1,
    max: 10,
  })
  maxAttempts!: number;

  @Prop({
    default: 2000,
    min: 1000,
    max: 60000,
  })
  backoffDelayMs!: number;

  @Prop({
    default: 5000,
    min: 1000,
    max: 30000,
  })
  timeoutMs!: number;

  @Prop({ default: Date.now })
  updatedAt!: Date;
}

export const WebhookConfigSchema =
  SchemaFactory.createForClass(WebhookConfig);

// Workspace Settings

@Schema({ _id: false })
export class WorkspaceSettings {
  @Prop({ default: 'UTC' })
  timezone!: string;

  @Prop({ default: 'en-IN' })
  locale!: string;

  @Prop({ default: 'INR' })
  currency!: string;
}

export const WorkspaceSettingsSchema =
  SchemaFactory.createForClass(WorkspaceSettings);

// Main Workspace Schema

@Schema({
  collection: 'workspaces',
  timestamps: true,
  strict: true,
  minimize: false,
})
export class Workspace {
  @Prop({
    required: true,
    trim: true,
    maxlength: 120,
  })
  name!: string;

  @Prop({
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 100,
    match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  })
  slug!: string;

  @Prop({
    trim: true,
    maxlength: 1000,
  })
  description?: string;

  @Prop({
    type: String,
    enum: WorkspaceStatus,
    default: WorkspaceStatus.ACTIVE,
    index: true,
  })
  status!: WorkspaceStatus;

  @Prop({
    type: OrganizationSchema,
    default: () => ({}),
  })
  organization!: Organization;

  @Prop({
    type: ContactSchema,
    default: () => ({}),
  })
  contact!: Contact;

  @Prop({
    type: AddressSchema,
    default: () => ({}),
  })
  address!: Address;

  @Prop({
    required: true,
    unique: true,
    select: false,
  })
  apiKeyHash!: string;

  @Prop({
    required: true,
    unique: true,
    select: false,
  })
  providerKeyHash!: string;

  @Prop({ default: Date.now })
  credentialsUpdatedAt!: Date;

  @Prop({
    type: WebhookConfigSchema,
    required: true,
  })
  webhook!: WebhookConfig;

  @Prop({
    type: WorkspaceSettingsSchema,
    default: () => ({}),
  })
  settings!: WorkspaceSettings;

  @Prop({
    type: MongooseSchema.Types.Mixed,
    default: () => ({}),
  })
  metadata!: Record<string, unknown>;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
  })
  createdBy!: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    default: null,
  })
  updatedBy!: Types.ObjectId | null;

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

export const WorkspaceSchema =
  SchemaFactory.createForClass(Workspace);

WorkspaceSchema.index({
  status: 1,
  createdAt: -1,
});
