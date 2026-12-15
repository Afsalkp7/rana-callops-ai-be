import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';

import { getConnectionToken } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';

import type { Connection } from 'mongoose';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';

import { createTestApp } from './helpers/test-app.js';

describe('Application Health (E2E)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('should use isolated test infrastructure', () => {
    const connection = app.get<Connection>(
      getConnectionToken(),
    );

    const config = app.get(ConfigService);

    expect(connection.name).toBe('callops_test');

    expect(config.get('REDIS_HOST'))
      .toBe('127.0.0.1');

    expect(String(config.get('REDIS_PORT')))
      .toBe('6380');

    expect(config.get('WEBHOOK_WORKER_ENABLED'))
      .toBe('false');

    expect(process.env.NODE_ENV).toBe('test');
  });

  it('should return healthy application status', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .get('/api/v1/health')
      .expect(200);

    expect(response.body.status).toBe('healthy');

    expect(response.body.services.mongodb)
      .toBe('up');

    expect(response.body.services.redis)
      .toBe('up');
  });
});