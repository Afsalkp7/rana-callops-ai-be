import { Module } from '@nestjs/common';

import {
  WebhooksController,
} from './webhooks.controller.js';

import {
  ProviderKeyGuard,
} from './guards/provider-key.guard.js';

import {
  CallsModule,
} from '../calls/calls.module.js';

import {
  WorkspacesModule,
} from '../workspaces/workspaces.module.js';

@Module({
  imports: [
    CallsModule,
    WorkspacesModule,
  ],

  controllers: [WebhooksController],

  providers: [ProviderKeyGuard],
})
export class WebhooksModule {}