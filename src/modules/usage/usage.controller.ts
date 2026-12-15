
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

import { UsageService } from './usage.service.js';

import {
  UsageQueryDto,
} from './dto/usage-query.dto.js';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard.js';

import {
  WorkspaceAccessGuard,
} from '../workspaces/guards/workspace-access.guard.js';

@ApiTags('Usage')
@ApiBearerAuth()
@UseGuards(
  JwtAuthGuard,
  WorkspaceAccessGuard,
)
@Controller('workspaces/:workspaceId/usage')
export class UsageController {
  constructor(
    private readonly usageService: UsageService,
  ) {}

  @Get('summary')
  @ApiOperation({
    summary: 'Get workspace usage summary',
  })
  getSummary(
    @Param('workspaceId') workspaceId: string,
    @Query() dto: UsageQueryDto,
  ) {
    return this.usageService.getSummary(
      workspaceId,
      dto,
    );
  }

  @Get('history')
  @ApiOperation({
    summary: 'Get daily workspace usage',
  })
  getHistory(
    @Param('workspaceId') workspaceId: string,
    @Query() dto: UsageQueryDto,
  ) {
    return this.usageService.getHistory(
      workspaceId,
      dto,
    );
  }
}
