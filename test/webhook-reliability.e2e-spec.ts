import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  vi,
} from 'vitest';

import request from 'supertest';

import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';

import type { Model } from 'mongoose';
import type { Job } from 'bullmq';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';

import { createTestApp } from './helpers/test-app.js';

import {
  createTestFixtures,
} from './helpers/test-fixtures.js';

import type {
  TestFixtures,
} from './helpers/test-fixtures.js';

import {
  WebhookWorker,
} from '../src/modules/deliveries/workers/webhook.worker.js';

import {
  WebhookHttpService,
} from '../src/modules/deliveries/services/webhook-http.service.js';

import {
  WebhookDelivery,
} from '../src/modules/deliveries/schemas/webhook-delivery.schema.js';

import {
  Workspace,
} from '../src/modules/workspaces/schemas/workspace.schema.js';

import type {
  WebhookJobData,
} from '../src/modules/deliveries/constants/delivery-queue.constant.js';

import {
  decryptSecret,
} from '../src/common/utils/credentials.util.js';

import {
  verifyWebhookSignature,
} from '../src/common/utils/webhook-signature.util.js';

describe('Webhook Reliability (Integration)', () => {
  let app: INestApplication<App>;
  let fixtures: TestFixtures;

  let worker: WebhookWorker;

  let deliveryModel: Model<WebhookDelivery>;
  let workspaceModel: Model<Workspace>;

  let config: ConfigService;

  const API = '/api/v1';

  const mockPost = vi.fn<
    WebhookHttpService['post']
  >();

  beforeAll(async () => {
    app = await createTestApp();
    fixtures = await createTestFixtures(app);

    config = app.get(ConfigService);

    deliveryModel = app.get<Model<WebhookDelivery>>(
      getModelToken(WebhookDelivery.name),
    );

    workspaceModel = app.get<Model<Workspace>>(
      getModelToken(Workspace.name),
    );

    // Separate worker configuration.
    // Application background worker remains disabled.

    const workerConfig = new ConfigService({
      WEBHOOK_WORKER_ENABLED: 'true',
      WEBHOOK_ENCRYPTION_KEY:
        config.getOrThrow<string>(
          'WEBHOOK_ENCRYPTION_KEY',
        ),
    });

    vi.spyOn(workerConfig, 'get')
      .mockImplementation(
        ((key: string) => {
          if (key === 'WEBHOOK_WORKER_ENABLED') {
            return 'true';
          }

          return config.get(key);
        }) as ConfigService['get'],
      );

    worker = new WebhookWorker(
      deliveryModel,
      workspaceModel,
      workerConfig,
      {
        post: mockPost,
      } as unknown as WebhookHttpService,
    );
  });

  afterAll(async () => {
    vi.restoreAllMocks();

    if (app) {
      await app.close();
    }
  });

  const createDelivery = async () => {
    const workspace = fixtures.workspaceA;

    const completedAt = new Date(
      '2026-12-15T10:00:00Z',
    );

    const response = await request(app.getHttpServer())
      .post(`${API}/webhooks/provider/call-completed`)
      .set('x-provider-key', workspace.providerKey)
      .send({
        eventId: randomUUID(),
        callId: randomUUID(),
        eventType: 'call.completed',
        direction: 'inbound',
        durationSeconds: 60,
        startedAt: new Date(
          completedAt.getTime() - 60000,
        ).toISOString(),
        completedAt: completedAt.toISOString(),
      })
      .expect(200);

    const delivery = await deliveryModel
      .findOne({
        deliveryId: response.body.delivery.id,
      })
      .lean()
      .exec();

    if (!delivery) {
      throw new Error('Delivery was not created');
    }

    return delivery._id.toString();
  };

  const getDelivery = async (id: string) => {
    const delivery = await deliveryModel
      .findById(id)
      .lean()
      .exec();

    if (!delivery) {
      throw new Error('Delivery not found');
    }

    return delivery;
  };

  const processAttempt = async (
    id: string,
    generation: number,
    attempt: number,
  ) => {
    await worker.process({
      data: {
        deliveryId: id,
        generation,
        attempt,
      },
    } as Job<WebhookJobData>);
  };

  // Advance the scheduled retry without waiting
  // for the actual backoff interval.

  const makeDue = async (id: string) => {
    await deliveryModel.updateOne(
      { _id: id },
      {
        $set: {
          nextAttemptAt: new Date(Date.now() - 1000),
        },
      },
    );
  };

  const replay = (
    id: string,
    workspace = fixtures.workspaceA,
  ) =>
    request(app.getHttpServer())
      .post(
        `${API}/workspaces/${workspace.workspaceId}/deliveries/${id}/replay`,
      )
      .set('Authorization', `Bearer ${workspace.token}`);

  const getUsage = async () => {
    const workspace = fixtures.workspaceA;

    const response = await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspace.workspaceId}/usage/summary`,
      )
      .query({
        fromDate: '2026-12-15',
        toDate: '2026-12-15',
      })
      .set('Authorization', `Bearer ${workspace.token}`)
      .expect(200);

    return response.body.data;
  };

  const createDeadLetter = async () => {
    mockPost.mockReset();
    mockPost.mockResolvedValue(503);

    const id = await createDelivery();

    for (let attempt = 1; attempt <= 3; attempt++) {
      await makeDue(id);
      await processAttempt(id, 0, attempt);
    }

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('dead_letter');

    return id;
  };

  it('should create a pending delivery for a completed call', async () => {
    const id = await createDelivery();

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('pending');
    expect(delivery.attempts).toBe(0);
    expect(delivery.generation).toBe(0);
    expect(delivery.deliveryId).toBeTruthy();
  });

  it('should mark a successful webhook as delivered', async () => {
    mockPost.mockReset();
    mockPost.mockResolvedValue(200);

    const id = await createDelivery();

    await processAttempt(id, 0, 1);

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('delivered');
    expect(delivery.attempts).toBe(1);
    expect(delivery.lastHttpStatus).toBe(200);
    expect(delivery.deliveredAt).toBeTruthy();
    expect(delivery.nextAttemptAt).toBeNull();

    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it('should send correctly signed webhook headers', async () => {
    mockPost.mockReset();
    mockPost.mockResolvedValue(200);

    const id = await createDelivery();

    await processAttempt(id, 0, 1);

    const delivery = await getDelivery(id);

    const [url, payload, headers, timeout] =
      mockPost.mock.calls[0];

    const workspace = await workspaceModel
      .findById(fixtures.workspaceA.workspaceId)
      .select('+webhook.secretEncrypted')
      .exec();

    if (!workspace) {
      throw new Error('Workspace not found');
    }

    const secret = decryptSecret(
      workspace.webhook.secretEncrypted,
      config.getOrThrow<string>(
        'WEBHOOK_ENCRYPTION_KEY',
      ),
    );

    expect(url).toBe(delivery.targetUrl);
    expect(timeout).toBe(delivery.timeoutMs);

    expect(headers['X-Webhook-Id'])
      .toBe(delivery.deliveryId);

    expect(headers['X-Webhook-Event'])
      .toBe('call.completed');

    expect(JSON.parse(payload))
      .toEqual(delivery.payload);

    expect(
      verifyWebhookSignature(
        payload,
        headers['X-Webhook-Timestamp'],
        secret,
        headers['X-Webhook-Signature'],
      ),
    ).toBe(true);
  });

  it('should schedule a retry after HTTP failure', async () => {
    mockPost.mockReset();
    mockPost.mockResolvedValue(503);

    const id = await createDelivery();

    const before = Date.now();

    await processAttempt(id, 0, 1);

    const after = Date.now();

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('retrying');
    expect(delivery.attempts).toBe(1);
    expect(delivery.lastHttpStatus).toBe(503);
    expect(delivery.lastError).toBe('HTTP 503');

    const nextAttempt = new Date(
      delivery.nextAttemptAt!,
    ).getTime();

    expect(nextAttempt)
      .toBeGreaterThanOrEqual(before + 2000);

    expect(nextAttempt)
      .toBeLessThanOrEqual(after + 2000);
  });

  it('should apply exponential backoff', async () => {
    mockPost.mockReset();
    mockPost.mockResolvedValue(503);

    const id = await createDelivery();

    await processAttempt(id, 0, 1);

    await makeDue(id);

    const before = Date.now();

    await processAttempt(id, 0, 2);

    const after = Date.now();

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('retrying');
    expect(delivery.attempts).toBe(2);

    const nextAttempt = new Date(
      delivery.nextAttemptAt!,
    ).getTime();

    // Second failure: 2000 * 2 = 4000ms.

    expect(nextAttempt)
      .toBeGreaterThanOrEqual(before + 4000);

    expect(nextAttempt)
      .toBeLessThanOrEqual(after + 4000);
  });

  it('should not process a retry before its scheduled time', async () => {
    mockPost.mockReset();
    mockPost.mockResolvedValue(503);

    const id = await createDelivery();

    await processAttempt(id, 0, 1);

    // Keep the retry safely in the future.
    await deliveryModel.updateOne(
      { _id: id },
      {
        $set: {
          nextAttemptAt: new Date(Date.now() + 60000),
        },
      },
    );

    await processAttempt(id, 0, 2);

    const delivery = await getDelivery(id);

    expect(delivery.attempts).toBe(1);
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it('should move exhausted deliveries to dead letter', async () => {
    const id = await createDeadLetter();

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('dead_letter');
    expect(delivery.attempts).toBe(3);
    expect(delivery.deadLetteredAt).toBeTruthy();
    expect(delivery.nextAttemptAt).toBeNull();

    expect(mockPost).toHaveBeenCalledTimes(3);

    await processAttempt(id, 0, 4);

    expect(mockPost).toHaveBeenCalledTimes(3);
  });

  it('should expose failed deliveries in the dead-letter API', async () => {
    const id = await createDeadLetter();

    const workspace = fixtures.workspaceA;

    const response = await request(app.getHttpServer())
      .get(
        `${API}/workspaces/${workspace.workspaceId}/deliveries/dead-letter`,
      )
      .query({ limit: 100 })
      .set('Authorization', `Bearer ${workspace.token}`)
      .expect(200);

    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id,
          status: 'dead_letter',
        }),
      ]),
    );
  });

  it('should replay a dead-letter delivery without changing usage', async () => {
    const id = await createDeadLetter();

    const before = await getDelivery(id);
    const usageBefore = await getUsage();

    await replay(id).expect(202);

    const pending = await getDelivery(id);

    expect(pending.status).toBe('pending');
    expect(pending.attempts).toBe(0);
    expect(pending.replayCount).toBe(1);
    expect(pending.generation).toBe(1);

    expect(pending.deliveryId)
      .toBe(before.deliveryId);

    expect(pending.payload)
      .toEqual(before.payload);

    mockPost.mockReset();
    mockPost.mockResolvedValue(200);

    await processAttempt(id, 1, 1);

    const delivered = await getDelivery(id);

    expect(delivered.status).toBe('delivered');
    expect(delivered.attempts).toBe(1);

    const usageAfter = await getUsage();

    expect(usageAfter).toEqual(usageBefore);
  });

  it('should allow only one concurrent replay request', async () => {
    const id = await createDeadLetter();

    const responses = await Promise.all([
      replay(id),
      replay(id),
    ]);

    expect(
      responses.map((r) => r.status).sort(),
    ).toEqual([202, 409]);

    const delivery = await getDelivery(id);

    expect(delivery.replayCount).toBe(1);
    expect(delivery.generation).toBe(1);
  });

  it('should reject replay of a delivered webhook', async () => {
    mockPost.mockReset();
    mockPost.mockResolvedValue(200);

    const id = await createDelivery();

    await processAttempt(id, 0, 1);

    await replay(id).expect(409);
  });

  it('should reject stale jobs from a previous generation', async () => {
    const id = await createDeadLetter();

    await replay(id).expect(202);

    mockPost.mockReset();
    mockPost.mockResolvedValue(200);

    // Generation 0 is no longer valid.
    await processAttempt(id, 0, 1);

    expect(mockPost).not.toHaveBeenCalled();

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('pending');
    expect(delivery.generation).toBe(1);
    expect(delivery.attempts).toBe(0);
  });

  it('should prevent concurrent workers from claiming the same attempt', async () => {
    mockPost.mockReset();
    mockPost.mockResolvedValue(200);

    const id = await createDelivery();

    await Promise.all([
      processAttempt(id, 0, 1),
      processAttempt(id, 0, 1),
      processAttempt(id, 0, 1),
    ]);

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('delivered');
    expect(delivery.attempts).toBe(1);
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it('should prevent cross-tenant delivery replay', async () => {
    const id = await createDeadLetter();

    const workspaceB = fixtures.workspaceB;

    await replay(id, workspaceB).expect(404);

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('dead_letter');
    expect(delivery.replayCount).toBe(0);
  });

  it('should handle network errors as retryable failures', async () => {
    mockPost.mockReset();

    mockPost.mockRejectedValue(
      new Error('Connection timeout'),
    );

    const id = await createDelivery();

    await processAttempt(id, 0, 1);

    const delivery = await getDelivery(id);

    expect(delivery.status).toBe('retrying');
    expect(delivery.attempts).toBe(1);

    expect(delivery.lastError)
      .toBe('Webhook request failed');

    expect(delivery.lastHttpStatus).toBeNull();
  });
});