# CallOps — Reliable Call Event Processing Platform

![Node.js](https://img.shields.io/badge/Node.js-24-339933) ![NestJS](https://img.shields.io/badge/NestJS-12-E0234E) ![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6) ![MongoDB](https://img.shields.io/badge/MongoDB-Replica%20Set-47A248) ![Redis](https://img.shields.io/badge/Redis-BullMQ-DC382D)

CallOps is a multi-tenant backend service developed for the RANA AI technical assessment. It accepts completed phone-call events, records each logical call once, aggregates workspace usage, and asynchronously delivers signed webhooks to customer systems with retries, dead-letter handling and manual replay.

The focus is correctness under duplicate, concurrent, late and out-of-order events, tenant isolation, and recovery from external service failures. CallOps does not make phone calls or implement a voice agent.

## Contents

- [Architecture](#architecture)
- [Technology and dependencies](#technology-and-dependencies)
- [Data model](#data-model)
- [Reliability and security](#reliability-and-security)
- [Getting started](#getting-started)
- [Frontend setup](#frontend-setup)
- [API reference](#api-reference)
- [End-to-end demonstration](#end-to-end-demonstration)
- [Automated testing](#automated-testing)
- [Deployment and troubleshooting](#deployment-and-troubleshooting)
- [Scope and limitations](#scope-and-limitations)

## Architecture

```mermaid
flowchart TD
    P[Phone provider] -->|Provider key| API[NestJS REST API]
    F[Next.js dashboard] -->|JWT| API
    API --> G[Guards and DTO validation]
    G --> T
    subgraph T[MongoDB replica set - atomic transaction]
      C[Calls]
      U[Daily usage]
      O[Webhook deliveries / outbox]
    end
    O --> D[Outbox dispatcher - 5 second interval]
    D --> Q[Redis / BullMQ]
    Q --> W[Webhook worker - concurrency 5]
    W -->|Signed HTTP POST| CRM[Customer CRM]
    W -->|Delivery state and next attempt| O
    D -->|Recover expired leases| O
    API -->|Authorized replay| O
```

The backend and frontend are independently maintained repositories. MongoDB is the durable source of truth; Redis and BullMQ execute background work. The HTTP API does not wait for customer webhook delivery to finish.

### Request lifecycle

```mermaid
sequenceDiagram
    participant P as Provider
    participant A as CallOps API
    participant M as MongoDB
    participant D as Dispatcher
    participant Q as BullMQ
    participant W as Worker
    participant R as Customer CRM
    P->>A: POST call.completed + provider key
    A->>A: Resolve workspace and validate payload
    A->>M: Begin transaction and check call identity
    alt Existing call
        M-->>A: Existing call
        A-->>P: 200 duplicate true
    else New call
        A->>M: Insert call, increment usage, insert delivery
        A->>M: Commit transaction
        A-->>P: 200 duplicate false
    end
    D->>M: Find eligible deliveries
    D->>Q: Enqueue deterministic job
    Q->>W: Execute job
    W->>M: Atomic claim with lease
    W->>R: Signed webhook
    R-->>W: HTTP response
    W->>M: Delivered, retrying or dead letter
```

### Backend structure

```text
src/
  main.ts                 # Bootstrap, validation, CORS, Swagger
  app.module.ts           # Infrastructure and feature modules
  common/utils/           # Credentials, metadata, URL and signature helpers
  modules/
    auth/                 # JWT, login, guards, password service
    users/                # Users and initial administrator seeding
    workspaces/           # Onboarding, configuration and access guards
    workspace-members/   # Membership and roles
    calls/                # Ingestion, idempotency and call queries
    usage/                # Daily aggregation and reporting
    webhooks/             # Provider-facing webhook endpoint
    deliveries/           # Persistent outbox, dispatcher, worker and replay
    outbox/               # Reserved module; active dispatcher is in deliveries
    health/               # MongoDB and Redis health checks
test/                     # Integration tests and fixtures
vitest.config.e2e.ts
.env.example
package.json
```

## Technology and dependencies

Node.js 24 is the recommended runtime (development used 24.13.1). The project uses ECMAScript modules and TypeScript NodeNext resolution. NestJS provides dependency injection, modularity, guards and validation. MongoDB replica sets support multi-document transactions; Redis and BullMQ provide asynchronous execution. Next.js and TypeScript power the separate frontend.

### Runtime dependencies

| Package | Declared version | Purpose |
|---|---|---|
| `@nestjs/axios` | `^12.0.2` | Nest HTTP integration |
| `@nestjs/bullmq` | `^12.0.2` | Nest queue integration |
| `@nestjs/common` | `^12.0.1` | Nest decorators and primitives |
| `@nestjs/config` | `^12.1.1` | Environment configuration |
| `@nestjs/core` | `^12.0.1` | Nest application runtime |
| `@nestjs/jwt` | `^12.0.5` | JWT signing and verification |
| `@nestjs/mongoose` | `^12.0.2` | MongoDB model integration |
| `@nestjs/platform-express` | `^12.0.1` | Express HTTP adapter |
| `@nestjs/schedule` | `^12.0.4` | Scheduled dispatcher |
| `@nestjs/swagger` | `^12.1.3` | OpenAPI documentation |
| `axios` | `^1.22.0` | Outbound HTTP requests |
| `bcrypt` | `^6.0.0` | Password hashing |
| `bullmq` | `^6.7.14` | Background job queue |
| `class-transformer` | `^0.5.1` | DTO transformation |
| `class-validator` | `^0.15.1` | DTO validation |
| `ioredis` | `^6.1.1` | Redis client |
| `ipaddr.js` | `^2.5.0` | IP classification for SSRF safeguards |
| `mongoose` | `^9.13.4` | MongoDB ODM |
| `reflect-metadata` | `^0.2.2` | Decorator metadata |
| `rxjs` | `^7.8.1` | Reactive primitives used by Nest |

### Development dependencies

| Package | Declared version | Purpose |
|---|---|---|
| `@nestjs/cli` | `^12.0.0` | Nest CLI and build |
| `@nestjs/schematics` | `^12.0.0` | Nest scaffolding |
| `@nestjs/testing` | `^12.7.0` | Nest testing module |
| `@types/bcrypt` | `^6.0.0` | bcrypt types |
| `@types/express` | `^5.0.0` | Express types |
| `@types/node` | `^24.0.0` | Node types |
| `@types/supertest` | `^7.2.1` | V8 coverage |
| `@vitest/coverage-v8` | `^4.1.2` | Linting |
| `oxlint` | `^1.58.0` | Type-aware linting |
| `oxlint-tsgolint` | `^7.0.2001` | Formatting |
| `prettier` | `^3.4.2` | Source map support |
| `source-map-support` | `^0.5.21` | HTTP integration testing |
| `supertest` | `^7.3.2` | TypeScript compiler |
| `typescript` | `^6.0.2` | Vitest tooling |
| `vite` | `^8.0.0` | Test runner |

Versions are package.json ranges, not a claim about exact resolved versions. Use the committed lockfile for reproducibility. Node's built-in `crypto` provides SHA-256, HMAC, AES-256-GCM and random identifiers; DNS and HTTP agents support outbound IP validation.

## Data model

```mermaid
erDiagram
    USERS ||--o{ WORKSPACE_MEMBERS : belongs
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : contains
    WORKSPACES ||--o{ CALLS : owns
    WORKSPACES ||--o{ USAGE : aggregates
    WORKSPACES ||--o{ WEBHOOK_DELIVERIES : owns
    CALLS ||--o{ WEBHOOK_DELIVERIES : produces
```

| Collection | Responsibility | Important uniqueness constraints |
|---|---|---|
| `users` | Identity, password hash, platform role and status | Email |
| `workspaces` | Tenant profile, credentials, webhook configuration | Slug, API key hash, provider key hash |
| `workspace_members` | User-to-workspace membership and role | User ID + workspace ID |
| `calls` | Immutable first accepted completed-call record | Workspace ID + provider + external call ID |
| `usage` | UTC daily totals, duration and direction counts | Workspace ID + date |
| `webhook_deliveries` | Persistent payload, destination, retry and lease state | Delivery UUID; workspace ID + call ID + event type |

Delivery indexes support due-job scans, expired lease recovery and workspace-scoped listings. Call indexes support workspace-scoped chronological queries. Workspace onboarding also uses a transaction to create the owner, workspace and membership together.

## Reliability and security

### Idempotency and transaction consistency

Call identity is `(workspaceId, provider, externalCallId)`, not event ID. A duplicate returns the original call without adding usage or creating another delivery. A unique compound index protects concurrent inserts; duplicate-key handling resolves races, including concurrent daily usage upserts. First accepted data wins; later corrections to the same call are not applied.

The transaction creates the call, increments the daily usage document and creates the delivery together. It uses primary read preference, snapshot read concern and majority write concern. A replica set is required even for a small deployment because standalone MongoDB does not support these multi-document transactions. A single-node development replica set enables transactions but does not provide high availability.

Usage is grouped by UTC completion date, not arrival date. `$inc` and upsert maintain daily aggregates; historical events update their original day. Usage history fills missing days with zero values.

### Transactional outbox and delivery lifecycle

A direct database write followed by a Redis enqueue has a dual-write failure window. Persisting the delivery in the same MongoDB transaction removes that window. The dispatcher polls every five seconds, selects up to 100 eligible records, and enqueues jobs with IDs derived from logical delivery ID, generation and attempt. BullMQ jobs have one execution attempt; application retries are scheduled in MongoDB. A temporary queue failure leaves durable delivery records available for later dispatch.

```mermaid
stateDiagram-v2
    [*] --> pending: Webhook enabled
    [*] --> skipped: Webhook disabled
    pending --> processing: Atomic claim
    queued --> processing: Eligible queued record
    retrying --> processing: Due attempt
    processing --> delivered: HTTP 2xx
    processing --> retrying: Failure or expired lease with attempts left
    processing --> dead_letter: Attempts exhausted
    processing --> skipped: Workspace unavailable or webhook disabled
    dead_letter --> pending: Authorized replay
```

`queued` is a supported status; the current dispatcher does not explicitly transition records to it. The worker claims due records atomically and increments attempts. Concurrency is five per worker instance.

**Lease-based locking:** `leaseToken` is a unique UUID for the current claim; `leaseUntil` expires after 120 seconds. The dispatcher recovers expired processing records, retrying or dead-lettering based on attempts remaining. Completion updates match the document ID, generation, processing status and lease token, preventing stale workers from overwriting newer state. There is no lease renewal in the current implementation.

**Retry:** non-2xx responses and request failures consume an attempt. Delay is `min(backoffDelayMs * 2 ** (attempts - 1), 3600000)`. For three maximum attempts and a 2,000 ms base, retry eligibility begins after 2 and 4 seconds respectively; polling adds latency. Expired leases are recovered separately. Dead letters retain the payload and last failure details.

**Replay:** only a workspace owner or platform admin may replay a dead letter. An atomic conditional update resets attempts, increments generation and replay count, and schedules the same delivery again. The logical UUID, payload and target URL remain stable; no call or usage is recreated. Generation rejects stale queue jobs. Concurrent replay requests cannot both transition the same dead letter.

### Authentication and tenant isolation

| Credential | Direction | Implementation |
|---|---|---|
| JWT | Dashboard user → API | HS256, issuer/audience and expiry validation, active user lookup |
| Provider key | Phone provider → API | SHA-256 hash lookup resolves active workspace; `x-provider-key` |
| API key | Customer software → API | Generated and hashed for future integrations; no authentication endpoint implemented |
| Signing secret | CallOps → customer CRM | AES-256-GCM encrypted at rest; HMAC-SHA256 signing |

Passwords use bcrypt. Admin onboarding returns generated credentials once; store them securely. Shared-database/shared-collection multi-tenancy uses JWT authentication, membership guards, owner/admin authorization and workspace-scoped database queries. Unauthorized cross-workspace access returns 404. The platform administrator intentionally has broader access. Provider requests cannot choose their own workspace ID. DTO validation rejects unknown fields; metadata has size, depth and unsafe-key restrictions.

### Outbound signature verification

Headers: `Content-Type: application/json`, `X-Webhook-Id`, `X-Webhook-Timestamp` (Unix seconds), `X-Webhook-Signature` (`sha256=<hex>`), `X-Webhook-Event`.

The signature is HMAC-SHA256 over `timestamp + '.' + raw JSON body`, using the workspace signing secret. The receiver must verify the exact raw bytes before parsing or reserializing the JSON. Example receiver-side Node.js logic (illustrative, not an included CRM endpoint):

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verify(rawBody, timestamp, signature, secret) {
  if (!/^\d+$/.test(timestamp) || !/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = 'sha256=' + createHmac('sha256', secret)
    .update(timestamp + '.').update(rawBody).digest('hex');
  return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}
```

The five-minute freshness window is a suggested receiver policy, not a feature of the existing signature helper. Receivers should also persist the stable `X-Webhook-Id` with a unique constraint and process it idempotently. Outbound delivery is at-least-once oriented, not exactly-once: a successful HTTP request followed by a worker crash can cause a repeat. Finite retry limits mean eventual delivery is not guaranteed without recovery.

Outbound HTTP safeguards validate URLs, reject private/non-public resolved IPs, pin the resolved address, disable redirects and proxies, and apply request timeouts and response size limits. Production deployments should additionally enforce network egress restrictions and HTTPS.

## Getting started

### 1. Prerequisites

- Git, Node.js 24.x and npm
- Docker Engine/Desktop with Docker Compose v2+ (for local MongoDB and Redis)
- Alternatively, MongoDB Atlas with transaction support and a reachable Redis instance
- Postman or curl for API testing; an optional external webhook mock such as Beeceptor

### 2. Clone the backend

Replace `YOUR_GITHUB_OWNER`, `YOUR_BACKEND_REPO` and `YOUR_FRONTEND_REPO` throughout this guide with the actual repository coordinates. The repositories are independent; the parent directory is only a local workspace.

```bash
mkdir callops
cd callops
git clone https://github.com/YOUR_GITHUB_OWNER/YOUR_BACKEND_REPO.git backend
cd backend
node --version
npm --version
npm ci
```

If the repository has no `package-lock.json`, use `npm install` instead and commit the generated lockfile. Do not commit `node_modules`, `.env`, `.env.test` or build output.

### 3. Start MongoDB and Redis

If the repository already contains a Compose file, inspect its ports and replica-set settings before running it. Otherwise create `compose.yaml` in the backend root with the following suggested local configuration:

```yaml
services:
  mongodb:
    image: mongo:8.0
    command: ["mongod", "--replSet", "rs0", "--bind_ip_all"]
    ports:
      - "127.0.0.1:27018:27017"
    volumes:
      - mongo_data:/data/db
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand({ping:1}).ok"]
      interval: 5s
      timeout: 5s
      retries: 20
  redis:
    image: redis:7.4-alpine
    command: ["redis-server", "--appendonly", "yes", "--maxmemory-policy", "noeviction"]
    ports:
      - "127.0.0.1:6379:6379"
    volumes:
      - redis_data:/data
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 20
volumes:
  mongo_data:
  redis_data:
```

```bash
docker compose up -d
docker compose ps
# Run once on a fresh MongoDB volume, after MongoDB is ready:
docker compose exec mongodb mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"mongodb:27017"}]})'
# Wait until isWritablePrimary is true:
docker compose exec mongodb mongosh --eval 'db.hello().isWritablePrimary'
docker compose exec redis redis-cli ping
```

Use `mongodb://127.0.0.1:27018/callops?replicaSet=rs0&directConnection=true` when running NestJS on the host. The direct connection avoids discovery of the container-only hostname. This unauthenticated, loopback-bound setup is for development only. Do not expose these ports publicly.

**Atlas alternative:** create a database user with appropriate permissions, allow your current IP in Network Access, and copy the driver connection string with database name `callops`. Keep Redis running locally. Avoid unrestricted IP access for production.

### 4. Configure environment variables

```bash
cp .env.example .env
# Generate two independent secrets; paste each into its matching variable:
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Edit `.env`:

```dotenv
NODE_ENV=development
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27018/callops?replicaSet=rs0&directConnection=true
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
FRONTEND_URL=http://localhost:3000
JWT_SECRET=REPLACE_WITH_FIRST_GENERATED_SECRET
JWT_EXPIRES_IN_SECONDS=3600
JWT_ISSUER=callops-api
JWT_AUDIENCE=callops-dashboard
BCRYPT_SALT_ROUNDS=12
SEED_ADMIN_ENABLED=true
ADMIN_FIRST_NAME=CallOps
ADMIN_LAST_NAME=Administrator
ADMIN_EMAIL=admin@callops.example
ADMIN_PASSWORD=REPLACE_WITH_A_STRONG_PASSWORD
WEBHOOK_ENCRYPTION_KEY=REPLACE_WITH_SECOND_GENERATED_64_HEX_SECRET
WEBHOOK_WORKER_ENABLED=true
WEBHOOK_ALLOW_LOCAL_MOCK=false
WEBHOOK_MAX_ATTEMPTS=5
WEBHOOK_BACKOFF_DELAY=2000
WEBHOOK_TIMEOUT=5000
WEBHOOK_DISPATCH_INTERVAL_MS=5000
```

| Variable(s) | Meaning |
|---|---|
| `NODE_ENV`, `PORT` | Runtime mode and HTTP port |
| `MONGODB_URI` | Transaction-capable database connection |
| `REDIS_HOST`, `REDIS_PORT` | BullMQ and health check connection |
| `FRONTEND_URL` | Allowed CORS origin |
| `JWT_SECRET` | Signing key, minimum 32 bytes |
| `JWT_EXPIRES_IN_SECONDS`, `JWT_ISSUER`, `JWT_AUDIENCE` | Token lifetime and validation claims |
| `BCRYPT_SALT_ROUNDS` | Password hashing cost (10–14) |
| `SEED_ADMIN_ENABLED`, `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Initial administrator; password 12 characters minimum, 72 UTF-8 bytes maximum |
| `WEBHOOK_ENCRYPTION_KEY` | Exactly 64 hexadecimal characters (32 bytes); preserve across restarts |
| `WEBHOOK_WORKER_ENABLED` | Enables dispatcher and worker processing |
| `WEBHOOK_ALLOW_LOCAL_MOCK` | Development-only exception for exact local mock URL; no mock controller is included |
| `WEBHOOK_MAX_ATTEMPTS`, `WEBHOOK_BACKOFF_DELAY`, `WEBHOOK_TIMEOUT` | Present in example environment; actual delivery policy comes from workspace configuration/schema defaults |
| `WEBHOOK_DISPATCH_INTERVAL_MS` | Present in example environment; actual dispatcher interval is currently fixed at 5,000 ms in code |

Never use placeholder secrets. Changing the encryption key without migrating existing encrypted secrets breaks outbound signing. Set `SEED_ADMIN_ENABLED=false` after the initial admin has been created and restart; seeding does not reset an existing admin password.

### 5. Run and build

```bash
npm run start:dev
```

Open another terminal:

```bash
curl -i http://localhost:4000/api/v1/health
```

Expected HTTP 200 with MongoDB and Redis both `up`. Swagger: <http://localhost:4000/docs>. API base: <http://localhost:4000/api/v1>.

For a production-style local build, stop the development server first:

```bash
npm run build
npm run start:prod
```

If the start script cannot find `dist/main`, inspect the emitted entry point (`find dist -name main.js`). With a rootDir of `.` the output may be `dist/src/main.js`; use `node dist/src/main.js` if that is the actual output, and align the production script accordingly. The supplied source archive does not include every build configuration file from the live repository.

## Frontend setup

The frontend is a separate Next.js/TypeScript repository, not a backend submodule. Keep both services running in separate terminals.

```bash
# From the backend directory:
cd ..
git clone https://github.com/YOUR_GITHUB_OWNER/YOUR_FRONTEND_REPO.git frontend
cd frontend
npm ci
```

If no lockfile exists, use `npm install`. Consult the frontend repository's README and `.env.example` for its actual environment contract. The intended frontend integration uses a server-side API base URL:

```bash
# If provided by the frontend repository:
cp .env.example .env.local
```

```dotenv
# Intended server-side Next.js configuration; verify against frontend source
BACKEND_API_URL=http://localhost:4000/api/v1
```

Do not put credentials or signing secrets in `NEXT_PUBLIC_*` variables. If the frontend uses a different variable name, follow its source rather than defining an unused variable.

```bash
npm run dev
# Open http://localhost:3000
# For production-style execution (if these scripts exist):
npm run build
npm run start
```

Log in using the seeded administrator, create a workspace, then log in as its owner. The dashboard is intended to expose workspace management, call history, usage and delivery monitoring, webhook configuration and manual replay. Verify the actual frontend README for exact scripts and features; frontend source was not included in the backend archive.

## API reference

All paths below are relative to `/api/v1`. JWT requests use `Authorization: Bearer <accessToken>`. Workspace read operations require an authorized member or platform admin; mutation permissions are narrower.

| # | Method | Path | Access | Success |
|---|---|---|---|---|
| 01 | GET | `/health` | Public | 200 |
| 02 | POST | `/auth/login` | Public | 200 |
| 03 | GET | `/auth/me` | JWT | 200 |
| 04 | POST | `/workspaces` | Platform admin | 201 |
| 05 | GET | `/workspaces` | JWT, scoped list | 200 |
| 06 | GET | `/workspaces/:id` | Workspace access | 200 |
| 07 | PATCH | `/workspaces/:id/webhook` | Owner/admin | 200 |
| 08 | POST | `/webhooks/provider/call-completed` | Provider key | 200 |
| 09 | GET | `/workspaces/:workspaceId/calls` | Workspace access | 200 |
| 10 | GET | `/workspaces/:workspaceId/calls/:callId` | Workspace access | 200 |
| 11 | GET | `/workspaces/:workspaceId/usage/summary` | Workspace access | 200 |
| 12 | GET | `/workspaces/:workspaceId/usage/history` | Workspace access | 200 |
| 13 | GET | `/workspaces/:workspaceId/deliveries` | Workspace access | 200 |
| 14 | GET | `/workspaces/:workspaceId/deliveries/:id` | Workspace access | 200 |
| 15 | GET | `/workspaces/:workspaceId/deliveries/dead-letter` | Workspace access | 200 |
| 16 | POST | `/workspaces/:workspaceId/deliveries/:id/replay` | Owner/admin | 202 |

The scaffold also exposes a root GET `/api/v1`. List endpoints support `page` and `limit`; workspace list supports search, calls support search/direction/date filters, deliveries support status. Usage date filters use `YYYY-MM-DD`, UTC, maximum 365 days; defaults are current UTC month start through today. Call date filters accept ISO timestamps. Use Swagger and DTOs for complete request schemas. Common errors: 400 invalid input, 401 invalid credentials, 403 insufficient role, 404 missing or inaccessible resource, 409 conflicts/ineligible replay, 503 unhealthy dependencies or transient ingestion failure.

## End-to-end demonstration

Use synthetic data only, especially with public webhook mock services. In Postman set `baseUrl=http://localhost:4000/api/v1` and store tokens/keys as private environment values. Never export real credentials.

### 1. Authenticate and create two workspaces

`POST /auth/login` with the seeded email and password. Save `data.accessToken` as `adminToken`. Use that token for `POST /workspaces`:

```json
{
  "name": "ABC Hospital",
  "slug": "abc-hospital",
  "owner": {
    "firstName": "Demo Owner",
    "email": "owner-a@example.com",
    "password": "DemoOnlyOwnerA!2026"
  },
  "webhook": {
    "url": "https://YOUR-MOCK-ENDPOINT.example/webhook",
    "enabled": true,
    "maxAttempts": 3,
    "backoffDelayMs": 2000,
    "timeoutMs": 5000
  }
}
```

Replace the URL with a real HTTPS mock endpoint configured to return 200. Save `data.workspace.id`, `credentials.providerKey`, `credentials.apiKey`, `credentials.webhookSecret` securely. Create workspace B with a different slug, owner email and password. Log in as each owner to obtain separate JWTs. Workspace creation returns credentials once; subsequent reads do not expose them.

### 2. Submit a call

`POST /webhooks/provider/call-completed`, header `x-provider-key: <workspace A provider key>`, JSON body:

```json
{
  "eventId": "demo-event-001",
  "callId": "demo-call-001",
  "eventType": "call.completed",
  "direction": "inbound",
  "durationSeconds": 120,
  "startedAt": "2026-12-15T10:00:00Z",
  "completedAt": "2026-12-15T10:02:00Z"
}
```

Expected: HTTP 200, `duplicate: false`, pending delivery. Repeat the exact request and then change only event ID: both return `duplicate: true`. Submit a new call ID with an earlier completion date to demonstrate late events. Use fresh IDs on subsequent rehearsals. Timestamps must have an explicit timezone and completion cannot precede start.

### 3. Check usage and delivery

With owner A's JWT, GET `/workspaces/:workspaceId/calls`, `/workspaces/:workspaceId/usage/summary?fromDate=2026-12-01&toDate=2026-12-31`, and `/workspaces/:workspaceId/deliveries`. Use a date range matching your events. On a fresh workspace the first call contributes one call and 120 seconds, regardless of duplicate submissions. Inspect the mock receiver for signed headers and payload.

### 4. Simulate failure and replay

Change the same mock URL to HTTP 503. Submit a fresh call ID. Ingestion succeeds independently; the worker retries and eventually marks the delivery `dead_letter` after three failed attempts. Poll `/workspaces/:workspaceId/deliveries/dead-letter`. Change the mock back to HTTP 200 and POST `/workspaces/:workspaceId/deliveries/:id/replay`. Use the MongoDB document `id` from the list, not the logical `deliveryId` UUID. Expect 202, then poll delivery details until `delivered`. Verify the stable logical ID, replay count and unchanged usage. Existing deliveries retain their original target URL and retry settings; changing workspace configuration does not rewrite their snapshots.

### 5. Verify tenant isolation

With owner A's JWT, request workspace A's calls (200), then workspace B's calls (404). Also try a workspace B call ID under workspace A's call detail path (404). Do not use the admin token for this demonstration. An invalid provider key returns 401; injecting `workspaceId` into the provider payload returns 400.

## Automated testing

The development run reported 53 passing tests across six suites. This is a reported result, not a coverage percentage or a guarantee for a new environment.

| Suite | Tests |
|---|---:|
| Application health | 2 |
| Tenant isolation | 12 |
| Call idempotency and concurrency | 8 |
| Usage aggregation | 10 |
| HMAC signature | 6 |
| Webhook reliability | 15 |
| Total | 53 |

Tests use Vitest and Supertest, a real isolated MongoDB database, and controlled HTTP responses for worker scenarios. Worker tests invoke the worker directly; they do not establish end-to-end BullMQ scheduling or live network reliability.

### Run the integration suite

```bash
docker run -d --name callops-test-redis -p 127.0.0.1:6380:6379 redis:7.4-alpine
# If it already exists, use: docker start callops-test-redis
cp .env .env.test
```

Edit `.env.test` to use the dedicated database `callops_test` and isolated Redis port. Keep valid JWT and encryption keys; use test-only admin credentials:

```dotenv
NODE_ENV=test
MONGODB_URI=mongodb://127.0.0.1:27018/callops_test?replicaSet=rs0&directConnection=true
REDIS_HOST=127.0.0.1
REDIS_PORT=6380
WEBHOOK_WORKER_ENABLED=false
WEBHOOK_ALLOW_LOCAL_MOCK=false
SEED_ADMIN_ENABLED=true
ADMIN_FIRST_NAME=Test
ADMIN_LAST_NAME=Administrator
ADMIN_EMAIL=admin@test.callops.example
ADMIN_PASSWORD=TestOnlyAdmin!2026
```

Keep the other required variables copied from `.env`. For Atlas, use the same transaction-capable cluster with a separate `callops_test` database, preferably separate test credentials. Test setup refuses any other database name or Redis host/port. Never enable the global worker on the test database; fixtures may leave pending deliveries. Test data accumulates; clean only the dedicated test database when appropriate.

```bash
npm run test:e2e
```

Other package scripts: `npm test` (default Vitest discovery; prefer the dedicated e2e command for integration tests), `npm run test:watch`, `npm run test:cov`, `npm run test:debug`, `npm run lint`, `npm run format`, `npm run start:debug`, `npm run deploy` (Nest deployment command; no hosting configuration is implied).

## Deployment and troubleshooting

Deploy the backend as a persistent Node process capable of running the scheduled dispatcher and BullMQ worker; a request-only serverless function is not suitable for this combined process. Use a managed replica set and durable Redis, configure secrets in the hosting environment, set the frontend origin, disable admin seeding after provisioning, and disable local mock access. Deploy the Next.js frontend separately with its backend URL configured. Current Redis configuration accepts host and port only; providers requiring password/TLS need connection configuration changes before deployment. Do not expose Swagger publicly without considering access controls.

| Symptom | Check |
|---|---|
| Docker daemon unavailable | Start Docker Engine/Desktop and check `docker info` |
| Port already in use | Inspect ports; local MongoDB uses 27018, Redis 6379, test Redis 6380 |
| Transaction requires replica set | Initialize `rs0`, wait for primary, check URI |
| Atlas connection timeout | IP access list, database credentials, DNS and connection string |
| Health returns 503 | Check both database and Redis connectivity |
| Admin login fails | Seed enabled on first startup, correct credentials, active admin; seed does not reset password |
| ESM import runtime error | Use type-only imports for type-only symbols; build success alone is insufficient |
| Delivery remains pending | Worker enabled, Redis reachable, dispatcher running, due timestamp and attempts |
| Webhook fails | Public DNS/IP, HTTPS endpoint, response code, timeout and workspace enabled status |
| Replay returns 409 | Only dead-letter deliveries are eligible |
| Frontend cannot reach API | Verify backend URL, port, CORS origin and frontend environment contract |
| Test setup rejects environment | Database must be `callops_test`, Redis `127.0.0.1:6380` |

## Scope and limitations

- API key authentication is provisioned but not implemented. Dashboard access uses JWT; ingestion uses provider keys.
- Usage aggregation is implemented; invoicing and payment processing are not.
- Outbound delivery can repeat; receiver-side idempotency is required. Finite attempts can end in dead letter.
- Lease renewal, full attempt-history collection, automated credential rotation/revocation, refresh tokens and rate limiting are not implemented.
- Webhook URL and retry policy are snapshotted; the signing secret is read from the workspace at execution time. No receiver implementation is included.
- DNS resolution is not independently time-bounded; production egress policy, monitoring, alerting and load testing are recommended.
- No production deployment, full live queue test or coverage percentage is claimed here.

---

Built by Afsal for the RANA AI technical assessment.