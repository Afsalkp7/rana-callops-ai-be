
import {
  Controller,
  Post,
  Body,
  Req,
  HttpCode,
  UseGuards,
} from '@nestjs/common';

import {
  ApiTags,
  ApiHeader,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';

import {
  CallsService,
} from '../calls/calls.service.js';

import {
  CallCompletedDto,
} from './dto/call-completed.dto.js';

import {
  ProviderKeyGuard,
} from './guards/provider-key.guard.js';

import type {
  ProviderRequest,
} from './interfaces/provider-request.interface.js';

@ApiTags('Provider Webhooks')
@Controller('webhooks/provider')
export class WebhooksController {
  constructor(
    private readonly callsService: CallsService,
  ) {}

  @Post('call-completed')
  @HttpCode(200)
  @UseGuards(ProviderKeyGuard)
  @ApiHeader({
    name: 'x-provider-key',
    required: true,
    description: 'Workspace provider API key',
  })
  @ApiOperation({
    summary: 'Receive call completed event',
  })
  @ApiResponse({
    status: 200,
    description: 'Event processed or duplicate',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid event payload',
  })
  @ApiResponse({
    status: 401,
    description: 'Invalid provider credentials',
  })
  @ApiResponse({
    status: 503,
    description: 'Temporary processing failure',
  })
  async callCompleted(
    @Body() dto: CallCompletedDto,
    @Req() request: ProviderRequest,
  ) {
    return this.callsService.processCompletedCall(
      dto,
      request.providerAccess.workspaceId,
      request.providerAccess.provider,
    );
  }
}
