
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
  DeliveriesService,
} from './deliveries.service.js';

import {
  ListDeliveriesDto,
} from './dto/list-deliveries.dto.js';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard.js';

import {
  WorkspaceAccessGuard,
} from '../workspaces/guards/workspace-access.guard.js';

@ApiTags('Webhook Deliveries')
@ApiBearerAuth()
@UseGuards(
  JwtAuthGuard,
  WorkspaceAccessGuard,
)
@Controller('workspaces/:workspaceId/deliveries')
export class DeliveriesController {
  constructor(
    private readonly deliveriesService:
      DeliveriesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List workspace webhook deliveries',
  })
  findAll(
    @Param('workspaceId') workspaceId: string,
    @Query() dto: ListDeliveriesDto,
  ) {
    return this.deliveriesService.findAll(
      workspaceId,
      dto,
    );
  }
}
