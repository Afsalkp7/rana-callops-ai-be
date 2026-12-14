
import {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv,
} from 'node:crypto';

export function generateApiKey(): string {
  return `co_live_${randomBytes(32).toString('hex')}`;
}

export function generateProviderKey(): string {
  return `co_provider_${randomBytes(32).toString('hex')}`;
}

export function generateWebhookSecret(): string {
  return `co_whsec_${randomBytes(32).toString('hex')}`;
}

export function hashCredential(
  credential: string,
): string {
  return createHash('sha256')
    .update(credential)
    .digest('hex');
}

function getEncryptionKey(
  keyHex: string,
): Buffer {
  if (!/^[a-fA-F0-9]{64}$/.test(keyHex)) {
    throw new Error(
      'Invalid webhook encryption key',
    );
  }

  return Buffer.from(keyHex, 'hex');
}

export function encryptSecret(
  secret: string,
  keyHex: string,
): string {
  const key = getEncryptionKey(keyHex);

  const iv = randomBytes(12);

  const cipher = createCipheriv(
    'aes-256-gcm',
    key,
    iv,
  );

  const encrypted = Buffer.concat([
    cipher.update(secret, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return [
    'v1',
    iv.toString('hex'),
    authTag.toString('hex'),
    encrypted.toString('hex'),
  ].join(':');
}

export function decryptSecret(
  value: string,
  keyHex: string,
): string {
  const key = getEncryptionKey(keyHex);

  const [version, iv, authTag, encrypted] =
    value.split(':');

  if (
    version !== 'v1' ||
    !iv ||
    !authTag ||
    !encrypted
  ) {
    throw new Error(
      'Invalid encrypted secret format',
    );
  }

  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(iv, 'hex'),
  );

  decipher.setAuthTag(
    Buffer.from(authTag, 'hex'),
  );

  return Buffer.concat([
    decipher.update(
      Buffer.from(encrypted, 'hex'),
    ),
    decipher.final(),
  ]).toString('utf8');
}
