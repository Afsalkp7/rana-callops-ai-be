import {
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';

import {
  ApiTags,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';

import { HealthService } from './health.service.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly healthService: HealthService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Check application health',
  })
  @ApiResponse({
    status: 200,
    description: 'All services are healthy',
  })
  @ApiResponse({
    status: 503,
    description: 'One or more services are unavailable',
  })
  async check() {
    const result = await this.healthService.check();

    if (result.status === 'unhealthy') {
      throw new ServiceUnavailableException(result);
    }

    return result;
  }
}