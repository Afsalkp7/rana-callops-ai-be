import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

const env = parseEnv(
  readFileSync(
    resolve(process.cwd(), '.env.test'),
    'utf8',
  ),
);

if (!env.MONGODB_URI) {
  throw new Error('Test MongoDB URI is missing');
}

const databaseName = new URL(env.MONGODB_URI)
  .pathname
  .replace(/^\//, '');

if (databaseName !== 'callops_test') {
  throw new Error(
    'Unsafe database: tests require callops_test',
  );
}

if (
  env.REDIS_HOST !== '127.0.0.1' ||
  env.REDIS_PORT !== '6380'
) {
  throw new Error(
    'Tests require isolated Redis on port 6380',
  );
}

Object.assign(process.env, env);

process.env.NODE_ENV = 'test';
process.env.WEBHOOK_WORKER_ENABLED = 'false';
process.env.WEBHOOK_ALLOW_LOCAL_MOCK = 'false';

console.log('[TEST] MongoDB:', databaseName);
console.log('[TEST] Redis port:', process.env.REDIS_PORT);
console.log('[TEST] Webhook worker disabled');