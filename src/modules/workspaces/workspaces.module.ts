import { Module } from '@nestjs/common';
import { WorkspacesService } from './workspaces.service.js';

@Module({
  providers: [WorkspacesService]
})
export class WorkspacesModule {}
