
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  WorkspacesController,
} from './workspaces.controller.js';

import {
  WorkspacesService,
} from './workspaces.service.js';

import {
  Workspace,
  WorkspaceSchema,
} from './schemas/workspace.schema.js';

import {
  UsersModule,
} from '../users/users.module.js';

import {
  AuthModule,
} from '../auth/auth.module.js';

import {
  WorkspaceMembersModule,
} from '../workspace-members/workspace-members.module.js';

import {
  WorkspaceAccessGuard,
} from './guards/workspace-access.guard.js';

import {
  WorkspaceOwnerGuard,
} from './guards/workspace-owner.guard.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Workspace.name,
        schema: WorkspaceSchema,
      },
    ]),

    UsersModule,
    AuthModule,
    WorkspaceMembersModule,
  ],

  controllers: [WorkspacesController],

  providers: [
    WorkspacesService,
    WorkspaceAccessGuard,
    WorkspaceOwnerGuard,
  ],

  exports: [
    WorkspacesService,
    WorkspaceAccessGuard,
    WorkspaceOwnerGuard,
    MongooseModule,
    WorkspaceMembersModule,
  ],
})
export class WorkspacesModule {}
