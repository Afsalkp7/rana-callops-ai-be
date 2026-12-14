import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  Usage,
  UsageSchema,
} from './schemas/usage.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Usage.name,
        schema: UsageSchema,
      },
    ]),
  ],
  exports: [MongooseModule],
})
export class UsageModule {}