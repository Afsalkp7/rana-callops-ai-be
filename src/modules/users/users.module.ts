
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  User,
  UserSchema,
} from './schemas/user.schema.js';

import {
  UsersService,
} from './users.service.js';

import {
  AdminSeeder,
} from './seeders/admin.seeder.js';

import {
  PasswordService,
} from '../auth/services/password.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: User.name,
        schema: UserSchema,
      },
    ]),
  ],

  providers: [
    UsersService,
    PasswordService,
    AdminSeeder,
  ],

  exports: [
    UsersService,
    PasswordService,
    MongooseModule,
  ],
})
export class UsersModule {}
