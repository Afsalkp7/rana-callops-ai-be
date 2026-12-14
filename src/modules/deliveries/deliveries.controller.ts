
import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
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

import {
  WorkspaceOwnerGuard,
} from '../workspaces/guards/workspace-owner.guard.js';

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

  // API-13: List deliveries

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

  // API-15: Dead letter list
  // Static route must be before :id

  @Get('dead-letter')
  @ApiOperation({
    summary: 'List dead letter deliveries',
  })
  @ApiResponse({
    status: 200,
    description: 'Dead letter list retrieved',
  })
  findDeadLetters(
    @Param('workspaceId') workspaceId: string,
    @Query() dto: ListDeliveriesDto,
  ) {
    return this.deliveriesService
      .findDeadLetters(
        workspaceId,
        dto,
      );
  }

  // API-14: Delivery details

  @Get(':id')
  @ApiOperation({
    summary: 'Get webhook delivery details',
  })
  @ApiResponse({
    status: 200,
    description: 'Delivery details retrieved',
  })
  @ApiResponse({
    status: 404,
    description: 'Delivery not found',
  })
  findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.deliveriesService.findOne(
      workspaceId,
      id,
    );
  }

  // API-16: Manual replay

  @Post(':id/replay')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(WorkspaceOwnerGuard)
  @ApiOperation({
    summary: 'Replay a dead letter delivery',
  })
  @ApiResponse({
    status: 202,
    description: 'Delivery scheduled for replay',
  })
  @ApiResponse({
    status: 403,
    description: 'Insufficient permissions',
  })
  @ApiResponse({
    status: 404,
    description: 'Delivery not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Delivery is not eligible for replay',
  })
  replay(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.deliveriesService.replay(
      workspaceId,
      id,
    );
  }
}
