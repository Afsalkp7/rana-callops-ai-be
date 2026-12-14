
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  WorkspaceMember,
  WorkspaceMemberSchema,
} from './schemas/workspace-member.schema.js';

import {
  WorkspaceMembersService,
} from './workspace-members.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: WorkspaceMember.name,
        schema: WorkspaceMemberSchema,
      },
    ]),
  ],

  providers: [WorkspaceMembersService],

  exports: [
    WorkspaceMembersService,
    MongooseModule,
  ],
})
export class WorkspaceMembersModule {}
