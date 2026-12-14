import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import type { Connection } from 'mongoose';
import { Redis } from 'ioredis';

@Injectable()
export class HealthService {
  constructor(
    @InjectConnection()
    private readonly connection: Connection,

    private readonly configService: ConfigService,
  ) {}

  async check() {
    const [mongodb, redis] = await Promise.all([
      this.checkMongoDB(),
      this.checkRedis(),
    ]);

    return {
      status:
        mongodb === 'up' && redis === 'up'
          ? 'healthy'
          : 'unhealthy',

      services: {
        mongodb,
        redis,
      },
    };
  }

  private async checkMongoDB(): Promise<'up' | 'down'> {
    try {
      if (
        this.connection.readyState !== 1 ||
        !this.connection.db
      ) {
        return 'down';
      }

      await this.connection.db.admin().command(
        { ping: 1 },
        { timeoutMS: 2000 },
      );

      return 'up';
    } catch {
      return 'down';
    }
  }

  private async checkRedis(): Promise<'up' | 'down'> {
    const redis = new Redis({
      host: this.configService.getOrThrow<string>(
        'REDIS_HOST',
      ),
      port: Number(
        this.configService.getOrThrow('REDIS_PORT'),
      ),
      lazyConnect: true,
      connectTimeout: 2000,
      commandTimeout: 2000,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      retryStrategy: () => null,
    });

    try {
      await redis.connect();

      const response = await redis.ping();

      return response === 'PONG' ? 'up' : 'down';
    } catch {
      return 'down';
    } finally {
      redis.disconnect();
    }
  }
}