
import {
  createHmac,
  timingSafeEqual,
} from 'node:crypto';

export function createWebhookSignature(
  payload: string,
  timestamp: string,
  secret: string,
): string {
  const signature = createHmac(
    'sha256',
    secret,
  )
    .update(`${timestamp}.${payload}`, 'utf8')
    .digest('hex');

  return `sha256=${signature}`;
}

export function verifyWebhookSignature(
  payload: string,
  timestamp: string,
  secret: string,
  receivedSignature: string,
): boolean {
  if (
    !/^sha256=[a-f0-9]{64}$/.test(
      receivedSignature,
    )
  ) {
    return false;
  }

  const expected = createWebhookSignature(
    payload,
    timestamp,
    secret,
  );

  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(
    receivedSignature,
  );

  return timingSafeEqual(
    expectedBuffer,
    receivedBuffer,
  );
}
