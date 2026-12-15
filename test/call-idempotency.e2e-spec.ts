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
import {
  createTestFixtures,
} from './helpers/test-fixtures.js';

import type {
  TestFixtures,
} from './helpers/test-fixtures.js';

describe('Call Idempotency (E2E)', () => {
  let app: INestApplication<App>;
  let fixtures: TestFixtures;

  const API = '/api/v1';

  const createPayload = (
    callId = randomUUID(),
    durationSeconds = 60,
    completedAt = new Date(),
  ) => ({
    eventId: randomUUID(),
    callId,
    eventType: 'call.completed',
    direction: 'inbound',
    durationSeconds,
    startedAt: new Date(
      completedAt.getTime() - durationSeconds * 1000,
    ).toISOString(),
    completedAt: completedAt.toISOString(),
  });

  type CallPayload = ReturnType<typeof createPayload>;

  const sendEvent = (
    payload: CallPayload,
    providerKey: string,
  ) =>
    request(app.getHttpServer())
      .post(`${API}/webhooks/provider/call-completed`)
      .set('x-provider-key', providerKey)
      .send(payload);

  const getCalls = async (
    workspace = fixtures.workspaceA,
  ) => {
    const response = await request(app.getHttpServer())
      .get(`${API}/workspaces/${workspace.workspaceId}/calls`)
      .set('Authorization', `Bearer ${workspace.token}`)
      .expect(200);

    return response.body.data;
  };

  const getUsage = async (
    workspace = fixtures.workspaceA,
  ) => {
    const response = await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspace.workspaceId}/usage/summary`,
      )
      .query({
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
      })
      .set('Authorization', `Bearer ${workspace.token}`)
      .expect(200);

    return response.body.data;
  };

  const getDeliveries = async (
    workspace = fixtures.workspaceA,
  ) => {
    const response = await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspace.workspaceId}/deliveries`,
      )
      .set('Authorization', `Bearer ${workspace.token}`)
      .expect(200);

    return response.body.data;
  };

  const testDate = new Date('2026-12-15T10:00:00Z');

  beforeAll(async () => {
    app = await createTestApp();
    fixtures = await createTestFixtures(app);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('should store a valid call exactly once', async () => {
    const payload = createPayload(
      randomUUID(),
      60,
      testDate,
    );

    const response = await sendEvent(
      payload,
      fixtures.workspaceA.providerKey,
    ).expect(200);

    expect(response.body.duplicate).toBe(false);

    const calls = await getCalls();

    expect(
      calls.filter(
        (call: { externalCallId: string }) =>
          call.externalCallId === payload.callId,
      ),
    ).toHaveLength(1);
  });

  it('should ignore duplicate events', async () => {
    const payload = createPayload(
      randomUUID(),
      90,
      testDate,
    );

    const before = await getUsage();

    const first = await sendEvent(
      payload,
      fixtures.workspaceA.providerKey,
    ).expect(200);

    const second = await sendEvent(
      payload,
      fixtures.workspaceA.providerKey,
    ).expect(200);

    expect(first.body.duplicate).toBe(false);
    expect(second.body.duplicate).toBe(true);

    expect(first.body.data.id)
      .toBe(second.body.data.id);

    const after = await getUsage();

    expect(after.totalCalls - before.totalCalls)
      .toBe(1);

    expect(
      after.totalDurationSeconds -
        before.totalDurationSeconds,
    ).toBe(90);
  });

  it('should deduplicate the same call with different event IDs', async () => {
    const payload = createPayload(
      randomUUID(),
      120,
      testDate,
    );

    const first = await sendEvent(
      payload,
      fixtures.workspaceA.providerKey,
    ).expect(200);

    const second = await sendEvent(
      {
        ...payload,
        eventId: randomUUID(),
      },
      fixtures.workspaceA.providerKey,
    ).expect(200);

    expect(first.body.duplicate).toBe(false);
    expect(second.body.duplicate).toBe(true);

    expect(first.body.data.id)
      .toBe(second.body.data.id);
  });

  it('should handle five concurrent duplicate requests', async () => {
    const payload = createPayload(
      randomUUID(),
      180,
      testDate,
    );

    const usageBefore = await getUsage();
    const deliveriesBefore = await getDeliveries();

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        sendEvent(
          payload,
          fixtures.workspaceA.providerKey,
        ).expect(200),
      ),
    );

    const successful = responses.filter(
      (response) => response.body.duplicate === false,
    );

    const duplicates = responses.filter(
      (response) => response.body.duplicate === true,
    );

    expect(successful).toHaveLength(1);
    expect(duplicates).toHaveLength(4);

    const callIds = new Set(
      responses.map((response) => response.body.data.id),
    );

    expect(callIds.size).toBe(1);

    const calls = await getCalls();

    expect(
      calls.filter(
        (call: { externalCallId: string }) =>
          call.externalCallId === payload.callId,
      ),
    ).toHaveLength(1);

    const usageAfter = await getUsage();
    const deliveriesAfter = await getDeliveries();

    expect(
      usageAfter.totalCalls - usageBefore.totalCalls,
    ).toBe(1);

    expect(
      usageAfter.totalDurationSeconds -
        usageBefore.totalDurationSeconds,
    ).toBe(180);

    expect(
      deliveriesAfter.length - deliveriesBefore.length,
    ).toBe(1);
  });

  it('should accept the same external call ID in different workspaces', async () => {
    const payload = createPayload(
      randomUUID(),
      45,
      testDate,
    );

    const first = await sendEvent(
      payload,
      fixtures.workspaceA.providerKey,
    ).expect(200);

    const second = await sendEvent(
      {
        ...payload,
        eventId: randomUUID(),
      },
      fixtures.workspaceB.providerKey,
    ).expect(200);

    expect(first.body.duplicate).toBe(false);
    expect(second.body.duplicate).toBe(false);

    expect(first.body.data.id)
      .not.toBe(second.body.data.id);

    expect(first.body.data.workspaceId)
      .toBe(fixtures.workspaceA.workspaceId);

    expect(second.body.data.workspaceId)
      .toBe(fixtures.workspaceB.workspaceId);
  });

  it('should reject an invalid provider key', async () => {
    await sendEvent(
      createPayload(),
      'invalid-provider-key',
    ).expect(401);
  });

  it('should reject a manually injected workspace ID', async () => {
    await request(app.getHttpServer())
      .post(`${API}/webhooks/provider/call-completed`)
      .set(
        'x-provider-key',
        fixtures.workspaceA.providerKey,
      )
      .send({
        ...createPayload(),
        workspaceId: fixtures.workspaceB.workspaceId,
      })
      .expect(400);
  });

  it('should reject negative call duration', async () => {
    await sendEvent(
      {
        ...createPayload(),
        durationSeconds: -10,
      },
      fixtures.workspaceA.providerKey,
    ).expect(400);
  });
});