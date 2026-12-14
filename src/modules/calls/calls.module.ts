
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  Call,
  CallSchema,
} from './schemas/call.schema.js';

import { CallsService } from './calls.service.js';

import {
  CallsController,
} from './calls.controller.js';

import {
  UsageModule,
} from '../usage/usage.module.js';

import {
  DeliveriesModule,
} from '../deliveries/deliveries.module.js';

import {
  WorkspacesModule,
} from '../workspaces/workspaces.module.js';

import {
  AuthModule,
} from '../auth/auth.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Call.name,
        schema: CallSchema,
      },
    ]),
    UsageModule,
    DeliveriesModule,
    WorkspacesModule,
    AuthModule,
  ],

  controllers: [CallsController],

  providers: [CallsService],

  exports: [
    CallsService,
    MongooseModule,
  ],
})
export class CallsModule {}
