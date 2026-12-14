
import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';

import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
} from '@nestjs/swagger';

import {
  CallsService,
} from './calls.service.js';

import {
  ListCallsDto,
} from './dto/list-calls.dto.js';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard.js';

import {
  WorkspaceAccessGuard,
} from '../workspaces/guards/workspace-access.guard.js';

@ApiTags('Calls')
@ApiBearerAuth()
@UseGuards(
  JwtAuthGuard,
  WorkspaceAccessGuard,
)
@Controller('workspaces/:workspaceId/calls')
export class CallsController {
  constructor(
    private readonly callsService: CallsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List workspace calls',
  })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @Query() dto: ListCallsDto,
  ) {
    return this.callsService.findAll(
      workspaceId,
      dto,
    );
  }

  @Get(':callId')
  @ApiOperation({
    summary: 'Get workspace call details',
  })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('callId') callId: string,
  ) {
    return this.callsService.findOne(
      workspaceId,
      callId,
    );
  }
}
