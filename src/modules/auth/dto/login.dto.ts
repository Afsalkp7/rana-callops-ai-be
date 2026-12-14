
import { ApiProperty } from '@nestjs/swagger';

import {
  IsEmail,
  IsString,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';

import { Transform } from 'class-transformer';

export class LoginDto {
  @ApiProperty({
    example: 'admin@callops.example',
  })
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value.trim().toLowerCase()
      : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({
    example: 'YourPassword',
    format: 'password',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password!: string;
}
