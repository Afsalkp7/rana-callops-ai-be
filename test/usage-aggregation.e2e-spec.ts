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

describe('Usage Aggregation (E2E)', () => {
  let app: INestApplication<App>;
  let fixtures: TestFixtures;

  const API = '/api/v1';

  const createPayload = (
    completedAt: string,
    durationSeconds: number,
    direction: 'inbound' | 'outbound' = 'inbound',
  ) => ({
    eventId: randomUUID(),
    callId: randomUUID(),
    eventType: 'call.completed',
    direction,
    durationSeconds,
    startedAt: new Date(
      new Date(completedAt).getTime() -
        durationSeconds * 1000,
    ).toISOString(),
    completedAt,
  });

  type CallPayload = ReturnType<typeof createPayload>;

  const sendEvent = (
    payload: CallPayload,
    workspace = fixtures.workspaceA,
  ) =>
    request(app.getHttpServer())
      .post(`${API}/webhooks/provider/call-completed`)
      .set('x-provider-key', workspace.providerKey)
      .send(payload)
      .expect(200);

  const getUsage = async (
    fromDate: string,
    toDate: string,
    workspace = fixtures.workspaceA,
  ) => {
    const response = await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspace.workspaceId}/usage/summary`,
      )
      .query({ fromDate, toDate })
      .set('Authorization', `Bearer ${workspace.token}`)
      .expect(200);

    return response.body.data;
  };

  const getHistory = async (
    fromDate: string,
    toDate: string,
  ) => {
    const workspace = fixtures.workspaceA;

    const response = await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspace.workspaceId}/usage/history`,
      )
      .query({ fromDate, toDate })
      .set('Authorization', `Bearer ${workspace.token}`)
      .expect(200);

    return response.body.data;
  };

  beforeAll(async () => {
    app = await createTestApp();
    fixtures = await createTestFixtures(app);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('should correctly aggregate inbound and outbound usage', async () => {
    await sendEvent(
      createPayload('2026-12-01T10:00:00Z', 60),
    );

    await sendEvent(
      createPayload(
        '2026-12-01T11:00:00Z',
        120,
        'outbound',
      ),
    );

    const usage = await getUsage(
      '2026-12-01',
      '2026-12-01',
    );

    expect(usage.totalCalls).toBe(2);
    expect(usage.totalDurationSeconds).toBe(180);
    expect(usage.totalDurationMinutes).toBe(3);
    expect(usage.inboundCalls).toBe(1);
    expect(usage.outboundCalls).toBe(1);
    expect(usage.averageDurationSeconds).toBe(90);
  });

  it('should assign late events to their original completion date', async () => {
    const payload = createPayload(
      '2026-12-02T10:00:00Z',
      90,
    );

    await sendEvent(payload);

    const usage = await getUsage(
      '2026-12-02',
      '2026-12-02',
    );

    expect(usage.totalCalls).toBe(1);
    expect(usage.totalDurationSeconds).toBe(90);
  });

  it('should correctly process out-of-order events', async () => {
    // Later call arrives first.
    await sendEvent(
      createPayload('2026-12-05T10:00:00Z', 120),
    );

    // Earlier call arrives second.
    await sendEvent(
      createPayload('2026-12-04T10:00:00Z', 60),
    );

    const earlier = await getUsage(
      '2026-12-04',
      '2026-12-04',
    );

    const later = await getUsage(
      '2026-12-05',
      '2026-12-05',
    );

    expect(earlier.totalCalls).toBe(1);
    expect(earlier.totalDurationSeconds).toBe(60);

    expect(later.totalCalls).toBe(1);
    expect(later.totalDurationSeconds).toBe(120);

    const combined = await getUsage(
      '2026-12-04',
      '2026-12-05',
    );

    expect(combined.totalCalls).toBe(2);
    expect(combined.totalDurationSeconds).toBe(180);
  });

  it('should not increase usage for duplicate late events', async () => {
    const payload = createPayload(
      '2026-12-06T10:00:00Z',
      150,
    );

    await sendEvent(payload);
    await sendEvent(payload);
    await sendEvent({
      ...payload,
      eventId: randomUUID(),
    });

    const usage = await getUsage(
      '2026-12-06',
      '2026-12-06',
    );

    expect(usage.totalCalls).toBe(1);
    expect(usage.totalDurationSeconds).toBe(150);
  });

  it('should maintain separate usage for each workspace', async () => {
    await sendEvent(
      createPayload('2026-12-07T10:00:00Z', 60),
      fixtures.workspaceA,
    );

    await sendEvent(
      createPayload('2026-12-07T10:00:00Z', 300),
      fixtures.workspaceB,
    );

    const usageA = await getUsage(
      '2026-12-07',
      '2026-12-07',
      fixtures.workspaceA,
    );

    const usageB = await getUsage(
      '2026-12-07',
      '2026-12-07',
      fixtures.workspaceB,
    );

    expect(usageA.totalCalls).toBe(1);
    expect(usageA.totalDurationSeconds).toBe(60);

    expect(usageB.totalCalls).toBe(1);
    expect(usageB.totalDurationSeconds).toBe(300);
  });

  it('should return zero usage for an empty date range', async () => {
    const usage = await getUsage(
      '2026-12-08',
      '2026-12-08',
    );

    expect(usage.totalCalls).toBe(0);
    expect(usage.totalDurationSeconds).toBe(0);
    expect(usage.inboundCalls).toBe(0);
    expect(usage.outboundCalls).toBe(0);
  });

  it('should include empty dates in usage history', async () => {
    await sendEvent(
      createPayload('2026-12-09T10:00:00Z', 60),
    );

    await sendEvent(
      createPayload('2026-12-11T10:00:00Z', 120),
    );

    const history = await getHistory(
      '2026-12-09',
      '2026-12-11',
    );

    expect(history).toHaveLength(3);

    expect(history[0].date).toBe('2026-12-09');
    expect(history[0].totalCalls).toBe(1);

    expect(history[1].date).toBe('2026-12-10');
    expect(history[1].totalCalls).toBe(0);
    expect(history[1].totalDurationSeconds).toBe(0);

    expect(history[2].date).toBe('2026-12-11');
    expect(history[2].totalCalls).toBe(1);
  });

  it('should aggregate usage using UTC completion date', async () => {
    await sendEvent(
      createPayload(
        '2026-12-13T01:00:00+05:30',
        60,
      ),
    );

    // 01:00 IST on Dec 13 = 19:30 UTC on Dec 12.
    const utcUsage = await getUsage(
      '2026-12-12',
      '2026-12-12',
    );

    const nextDayUsage = await getUsage(
      '2026-12-13',
      '2026-12-13',
    );

    expect(utcUsage.totalCalls).toBe(1);
    expect(utcUsage.totalDurationSeconds).toBe(60);
    expect(nextDayUsage.totalCalls).toBe(0);
  });

  it('should reject reversed usage date ranges', async () => {
    const workspace = fixtures.workspaceA;

    await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspace.workspaceId}/usage/summary`,
      )
      .query({
        fromDate: '2026-12-20',
        toDate: '2026-12-10',
      })
      .set('Authorization', `Bearer ${workspace.token}`)
      .expect(400);
  });

  it('should reject completion before call start', async () => {
    const payload = createPayload(
      '2026-12-14T10:00:00Z',
      60,
    );

    await request(app.getHttpServer())
      .post(`${API}/webhooks/provider/call-completed`)
      .set(
        'x-provider-key',
        fixtures.workspaceA.providerKey,
      )
      .send({
        ...payload,
        startedAt: '2026-12-14T11:00:00Z',
      })
      .expect(400);
  });
});