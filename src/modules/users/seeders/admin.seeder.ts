
import {
  Injectable,
  Logger,
} from '@nestjs/common';

import type {
  OnApplicationBootstrap,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';

import { Model } from 'mongoose';
import { isEmail } from 'class-validator';

import { User } from '../schemas/user.schema.js';

import {
  PlatformRole,
} from '../enums/platform-role.enum.js';

import {
  UserStatus,
} from '../enums/user-status.enum.js';

import {
  PasswordService,
} from '../../auth/services/password.service.js';

@Injectable()
export class AdminSeeder
  implements OnApplicationBootstrap
{
  private readonly logger =
    new Logger(AdminSeeder.name);

  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,

    private readonly configService: ConfigService,

    private readonly passwordService: PasswordService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const enabled =
      this.configService.get<string>(
        'SEED_ADMIN_ENABLED',
        'false',
      ) === 'true';

    if (!enabled) {
      return;
    }

    const email = this.configService
      .getOrThrow<string>('ADMIN_EMAIL')
      .trim()
      .toLowerCase();

    if (!isEmail(email)) {
      throw new Error('Invalid admin email');
    }

    await this.userModel.init();

    const existingUser = await this.userModel
      .findOne({ email })
      .exec();

    if (existingUser) {
      if (
        existingUser.platformRole !==
          PlatformRole.ADMIN ||
        existingUser.status !== UserStatus.ACTIVE ||
        existingUser.deletedAt
      ) {
        throw new Error(
          'Admin seed email belongs to an invalid account',
        );
      }

      this.logger.log(
        'Admin account already exists',
      );

      return;
    }

    const password =
      this.configService.getOrThrow<string>(
        'ADMIN_PASSWORD',
      );

    if (
      password.length < 12 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      throw new Error(
        'Admin password must be at least 12 characters and at most 72 bytes',
      );
    }

    const passwordHash =
      await this.passwordService.hash(password);

    await this.userModel.updateOne(
      { email },
      {
        $setOnInsert: {
          firstName:
            this.configService.get(
              'ADMIN_FIRST_NAME',
              'CallOps',
            ),

          lastName:
            this.configService.get(
              'ADMIN_LAST_NAME',
              'Administrator',
            ),

          email,
          passwordHash,
          platformRole: PlatformRole.ADMIN,
          status: UserStatus.ACTIVE,
          emailVerified: false,
          passwordChangedAt: new Date(),
          mustChangePassword: false,
          createdBy: null,
          deletedAt: null,
        },
      },
      {
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    ).exec();

    const seededUser = await this.userModel
      .findOne({ email })
      .exec();

    if (
      !seededUser ||
      seededUser.platformRole !== PlatformRole.ADMIN ||
      seededUser.status !== UserStatus.ACTIVE ||
      seededUser.deletedAt
    ) {
      throw new Error(
        'Admin account initialization failed',
      );
    }

    this.logger.log(
      'Admin account initialized successfully',
    );
  }
}
