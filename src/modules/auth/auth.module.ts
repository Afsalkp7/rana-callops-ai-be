
import { Module } from '@nestjs/common';

import {
  ConfigModule,
  ConfigService,
} from '@nestjs/config';

import { JwtModule } from '@nestjs/jwt';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import {
  JwtAuthGuard,
} from './guards/jwt-auth.guard.js';

import {
  AdminGuard,
} from './guards/admin.guard.js';

import {
  UsersModule,
} from '../users/users.module.js';

@Module({
  imports: [
    UsersModule,

    JwtModule.registerAsync({
      imports: [ConfigModule],

      inject: [ConfigService],

      useFactory: (config: ConfigService) => {
        const secret =
          config.getOrThrow<string>('JWT_SECRET');

        const expiresIn = Number(
          config.getOrThrow<string>(
            'JWT_EXPIRES_IN_SECONDS',
          ),
        );

        if (Buffer.byteLength(secret, 'utf8') < 32) {
          throw new Error(
            'JWT_SECRET must be at least 32 bytes',
          );
        }

        if (
          !Number.isSafeInteger(expiresIn) ||
          expiresIn <= 0
        ) {
          throw new Error(
            'Invalid JWT expiration configuration',
          );
        }

        const issuer =
          config.getOrThrow<string>('JWT_ISSUER');

        const audience =
          config.getOrThrow<string>('JWT_AUDIENCE');

        return {
          secret,

          signOptions: {
            algorithm: 'HS256',
            expiresIn,
            issuer,
            audience,
          },

          verifyOptions: {
            algorithms: ['HS256'],
            issuer,
            audience,
          },
        };
      },
    }),
  ],

  controllers: [AuthController],

  providers: [
    AuthService,
    JwtAuthGuard,
    AdminGuard,
  ],

  exports: [
    AuthService,
    JwtModule,
    JwtAuthGuard,
    AdminGuard,
    UsersModule,
  ],
})
export class AuthModule {}
