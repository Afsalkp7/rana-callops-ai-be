
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  Usage,
  UsageSchema,
} from './schemas/usage.schema.js';

import { UsageService } from './usage.service.js';

import {
  UsageController,
} from './usage.controller.js';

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
        name: Usage.name,
        schema: UsageSchema,
      },
    ]),
    AuthModule,
    WorkspacesModule,
  ],

  controllers: [UsageController],

  providers: [UsageService],

  exports: [
    MongooseModule,
    UsageService,
  ],
})
export class UsageModule {}
