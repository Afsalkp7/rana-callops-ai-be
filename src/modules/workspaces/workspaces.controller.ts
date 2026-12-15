
import {
  Controller,
  Post,
  Body,
  Req,
  UseGuards,
  Header,
} from '@nestjs/common';

import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';

import {
  WorkspacesService,
} from './workspaces.service.js';

import {
  CreateWorkspaceDto,
} from './dto/create-workspace.dto.js';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard.js';

import {
  AdminGuard,
} from '../auth/guards/admin.guard.js';

import type {
  AuthenticatedUser,
} from '../auth/interfaces/authenticated-user.interface.js';

import {
  Get,
  Patch,
  Param,
  Query,
} from '@nestjs/common';

import {
  ListWorkspacesDto,
} from './dto/list-workspaces.dto.js';

import {
  UpdateWebhookDto,
} from './dto/update-webhook.dto.js';

import {
  WorkspaceAccessGuard,
} from './guards/workspace-access.guard.js';

import {
  WorkspaceOwnerGuard,
} from './guards/workspace-owner.guard.js';

import type {
  WorkspaceRequest,
} from './interfaces/workspace-request.interface.js';

@ApiTags('Workspaces')
@Controller('workspaces')
export class WorkspacesController {
  constructor(
    private readonly workspacesService: WorkspacesService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Create workspace with owner',
  })
  @ApiResponse({
    status: 201,
    description: 'Workspace created successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request data',
  })
  @ApiResponse({
    status: 401,
    description: 'Authentication required',
  })
  @ApiResponse({
    status: 403,
    description: 'Admin access required',
  })
  @ApiResponse({
    status: 409,
    description: 'Duplicate workspace or owner',
  })
  async create(
    @Body() dto: CreateWorkspaceDto,

    @Req() request: {
      user: AuthenticatedUser;
    },
  ) {
    return this.workspacesService.create(
      dto,
      request.user.id,
    );
  }

  @Get()
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiOperation({
  summary: 'List accessible workspaces',
})
async findAll(
  @Query() dto: ListWorkspacesDto,
  @Req() request: WorkspaceRequest,
) {
  return this.workspacesService.findAll(
    dto,
    request.user,
  );
}

@Get(':id')
@UseGuards(
  JwtAuthGuard,
  WorkspaceAccessGuard,
)
@ApiBearerAuth()
@ApiOperation({
  summary: 'Get workspace details',
})
async findOne(
  @Param('id') id: string,
  @Req() request: WorkspaceRequest,
) {
  return this.workspacesService.findOne(
    id,
    request.user,
  );
}

@Patch(':id/webhook')
@UseGuards(
  JwtAuthGuard,
  WorkspaceAccessGuard,
  WorkspaceOwnerGuard,
)
@ApiBearerAuth()
@ApiOperation({
  summary: 'Update webhook configuration',
})
async updateWebhook(
  @Param('id') id: string,
  @Body() dto: UpdateWebhookDto,
  @Req() request: WorkspaceRequest,
) {
  return this.workspacesService.updateWebhook(
    id,
    dto,
    request.user,
  );
}

}
