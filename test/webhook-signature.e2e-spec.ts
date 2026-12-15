import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';

import {
  createWebhookSignature,
  verifyWebhookSignature,
} from '../src/common/utils/webhook-signature.util.js';

describe('Webhook Signature', () => {
  const secret = 'test-webhook-secret';

  const timestamp = '1797328800';

  const payload = JSON.stringify({
    eventType: 'call.completed',
    callId: 'call-1001',
    durationSeconds: 60,
  });

  const signature = createWebhookSignature(
    payload,
    timestamp,
    secret,
  );

  it('should generate a valid SHA256 HMAC signature', () => {
    const expected =
      'sha256=' +
      createHmac('sha256', secret)
        .update(`${timestamp}.${payload}`, 'utf8')
        .digest('hex');

    expect(signature).toBe(expected);
    expect(signature).toMatch(/^sha256=[a-f0-9]{64}$/);
  });

  it('should verify a valid signature', () => {
    expect(
      verifyWebhookSignature(
        payload,
        timestamp,
        secret,
        signature,
      ),
    ).toBe(true);
  });

  it('should reject a tampered payload', () => {
    const modifiedPayload = JSON.stringify({
      eventType: 'call.completed',
      callId: 'call-1001',
      durationSeconds: 600,
    });

    expect(
      verifyWebhookSignature(
        modifiedPayload,
        timestamp,
        secret,
        signature,
      ),
    ).toBe(false);
  });

  it('should reject an incorrect secret', () => {
    expect(
      verifyWebhookSignature(
        payload,
        timestamp,
        'incorrect-secret',
        signature,
      ),
    ).toBe(false);
  });

  it('should reject a modified timestamp', () => {
    expect(
      verifyWebhookSignature(
        payload,
        '1797328900',
        secret,
        signature,
      ),
    ).toBe(false);
  });

  it('should reject malformed signatures', () => {
    for (const invalid of [
      '',
      'invalid',
      'sha256=123',
      'sha256=' + 'z'.repeat(64),
    ]) {
      expect(
        verifyWebhookSignature(
          payload,
          timestamp,
          secret,
          invalid,
        ),
      ).toBe(false);
    }
  });
});