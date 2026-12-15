import request from 'supertest';
import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';

const API = '/api/v1';

export async function login(
  app: INestApplication<App>,
  email: string,
  password: string,
): Promise<string> {
  const response = await request(app.getHttpServer())
    .post(`${API}/auth/login`)
    .send({ email, password })
    .expect(200);

  return response.body.data.accessToken;
}

export async function createWorkspaceFixture(
  app: INestApplication<App>,
  adminToken: string,
  label: string,
) {
  const suffix = randomUUID().slice(0, 8);

  const email = `owner-${suffix}@test.callops.example`;
  const password = 'TestOwner@2026!';

  const response = await request(app.getHttpServer())
    .post(`${API}/workspaces`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: `Test Workspace ${label}`,
      slug: `test-${label.toLowerCase()}-${suffix}`,
      owner: {
        firstName: `Owner ${label}`,
        email,
        password,
      },
      webhook: {
        url: 'https://example.com/webhook',
        enabled: true,
        maxAttempts: 3,
        backoffDelayMs: 2000,
        timeoutMs: 5000,
      },
    })
    .expect(201);

  const token = await login(app, email, password);

  return {
    workspaceId: response.body.data.workspace.id,
    providerKey: response.body.credentials.providerKey,
    token,
    email,
    password,
  };
}

export async function createTestFixtures(
  app: INestApplication<App>,
) {
  const adminToken = await login(
    app,
    process.env.ADMIN_EMAIL!,
    process.env.ADMIN_PASSWORD!,
  );

  const workspaceA = await createWorkspaceFixture(
    app,
    adminToken,
    'A',
  );

  const workspaceB = await createWorkspaceFixture(
    app,
    adminToken,
    'B',
  );

  return {
    adminToken,
    workspaceA,
    workspaceB,
  };
}

export type TestFixtures = Awaited<
  ReturnType<typeof createTestFixtures>
>;