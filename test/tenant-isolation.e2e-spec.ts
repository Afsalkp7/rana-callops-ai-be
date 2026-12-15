import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from 'vitest';

import request from 'supertest';
import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';

import { createTestApp } from './helpers/test-app.js';
import { createTestFixtures } from './helpers/test-fixtures.js';
import type { TestFixtures } from './helpers/test-fixtures.js';

describe('Tenant Isolation (E2E)', () => {
  let app: INestApplication<App>;
  let fixtures: TestFixtures;

  let callAId: string;
  let callBId: string;

  const API = '/api/v1';

  beforeAll(async () => {
    app = await createTestApp();
    fixtures = await createTestFixtures(app);

    const createCall = async (providerKey: string) => {
      const response = await request(app.getHttpServer())
        .post(`${API}/webhooks/provider/call-completed`)
        .set('x-provider-key', providerKey)
        .send({
          eventId: randomUUID(),
          callId: randomUUID(),
          eventType: 'call.completed',
          direction: 'inbound',
          durationSeconds: 60,
          startedAt: new Date(
            Date.now() - 60000,
          ).toISOString(),
          completedAt: new Date().toISOString(),
        })
        .expect(200);

      return response.body.data.id;
    };

    callAId = await createCall(
      fixtures.workspaceA.providerKey,
    );

    callBId = await createCall(
      fixtures.workspaceB.providerKey,
    );
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('should create two independent workspaces', () => {
    expect(fixtures.workspaceA.workspaceId).toBeTruthy();
    expect(fixtures.workspaceB.workspaceId).toBeTruthy();

    expect(fixtures.workspaceA.workspaceId)
      .not.toBe(fixtures.workspaceB.workspaceId);

    expect(fixtures.workspaceA.providerKey)
      .not.toBe(fixtures.workspaceB.providerKey);
  });

  it('should allow Customer A to access Workspace A', async () => {
    const { workspaceA } = fixtures;

    await request(app.getHttpServer())
      .get(`${API}/workspaces/${workspaceA.workspaceId}`)
      .set('Authorization', `Bearer ${workspaceA.token}`)
      .expect(200);
  });

  it('should allow Customer B to access Workspace B', async () => {
    const { workspaceB } = fixtures;

    await request(app.getHttpServer())
      .get(`${API}/workspaces/${workspaceB.workspaceId}`)
      .set('Authorization', `Bearer ${workspaceB.token}`)
      .expect(200);
  });

  it('should prevent Customer A from accessing Workspace B', async () => {
    const { workspaceA, workspaceB } = fixtures;

    await request(app.getHttpServer())
      .get(`${API}/workspaces/${workspaceB.workspaceId}`)
      .set('Authorization', `Bearer ${workspaceA.token}`)
      .expect(404);
  });

  it('should prevent Customer B from accessing Workspace A', async () => {
    const { workspaceA, workspaceB } = fixtures;

    await request(app.getHttpServer())
      .get(`${API}/workspaces/${workspaceA.workspaceId}`)
      .set('Authorization', `Bearer ${workspaceB.token}`)
      .expect(404);
  });

  it('should return only Workspace A calls to Customer A', async () => {
    const { workspaceA } = fixtures;

    const response = await request(app.getHttpServer())
      .get(`${API}/workspaces/${workspaceA.workspaceId}/calls`)
      .set('Authorization', `Bearer ${workspaceA.token}`)
      .expect(200);

    const calls = response.body.data;

    expect(calls).toHaveLength(1);
    expect(calls[0].id).toBe(callAId);
    expect(calls[0].workspaceId).toBe(workspaceA.workspaceId);
  });

  it('should prevent Customer A from reading Workspace B calls', async () => {
    const { workspaceA, workspaceB } = fixtures;

    await request(app.getHttpServer())
      .get(`${API}/workspaces/${workspaceB.workspaceId}/calls`)
      .set('Authorization', `Bearer ${workspaceA.token}`)
      .expect(404);
  });

  it('should reject a cross-tenant call ID inside an authorized workspace', async () => {
    const { workspaceA } = fixtures;

    await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspaceA.workspaceId}/calls/${callBId}`,
      )
      .set('Authorization', `Bearer ${workspaceA.token}`)
      .expect(404);
  });

  it('should prevent Customer A from reading Workspace B usage', async () => {
    const { workspaceA, workspaceB } = fixtures;

    await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspaceB.workspaceId}/usage/summary`,
      )
      .set('Authorization', `Bearer ${workspaceA.token}`)
      .expect(404);
  });

  it('should prevent Customer A from reading Workspace B deliveries', async () => {
    const { workspaceA, workspaceB } = fixtures;

    await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspaceB.workspaceId}/deliveries`,
      )
      .set('Authorization', `Bearer ${workspaceA.token}`)
      .expect(404);
  });

  it('should prevent Customer A from updating Workspace B webhook', async () => {
    const { workspaceA, workspaceB } = fixtures;

    await request(app.getHttpServer())
      .patch(
        `${API}/workspaces/${workspaceB.workspaceId}/webhook`,
      )
      .set('Authorization', `Bearer ${workspaceA.token}`)
      .send({ enabled: false })
      .expect(404);
  });

  it('should reject requests without authentication', async () => {
    const { workspaceA } = fixtures;

    await request(app.getHttpServer())
      .get(`${API}/workspaces/${workspaceA.workspaceId}`)
      .expect(401);
  });
});