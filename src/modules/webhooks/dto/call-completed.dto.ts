
import {
  IsString,
  IsNotEmpty,
  IsIn,
  IsInt,
  IsOptional,
  IsISO8601,
  IsObject,
  Min,
  Max,
  MaxLength,
} from 'class-validator';

import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

import { Transform } from 'class-transformer';

export class CallCompletedDto {
  @ApiProperty({ example: 'event_1001' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  eventId!: string;

  @ApiProperty({ example: 'call_1001' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  callId!: string;

  @ApiProperty({ example: 'call.completed' })
  @IsIn(['call.completed'])
  eventType!: 'call.completed';

  @ApiProperty({ example: 'inbound' })
  @IsIn(['inbound', 'outbound'])
  direction!: 'inbound' | 'outbound';

  @ApiPropertyOptional({
    example: '+919876543210',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  from?: string;

  @ApiPropertyOptional({
    example: '+914952345678',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  to?: string;

  @ApiProperty({ example: 90 })
  @IsInt()
  @Min(0)
  @Max(86400)
  durationSeconds!: number;

  @ApiProperty({
    example: '2026-12-14T10:00:00.000Z',
  })
  @IsISO8601({
    strict: true,
    strictSeparator: true,
  })
  startedAt!: string;

  @ApiProperty({
    example: '2026-12-14T10:01:30.000Z',
  })
  @IsISO8601({
    strict: true,
    strictSeparator: true,
  })
  completedAt!: string;

  @ApiPropertyOptional({
    example: {
      agentId: 'agent_001',
      campaign: 'customer-support',
    },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
