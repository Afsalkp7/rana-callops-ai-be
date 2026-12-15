import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';

import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';

export async function createTestApp():
  Promise<INestApplication<App>> {

  const { AppModule } = await import(
    '../../src/app.module.js'
  );

  const moduleFixture =
    await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

  const app =
    moduleFixture.createNestApplication<
      INestApplication<App>
    >();

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  try {
    await app.init();
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}