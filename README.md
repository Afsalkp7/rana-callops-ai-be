# CallOps Backend

When a phone call ends, the phone provider sends CallOps an event. CallOps records the call, adds it to the customer's usage, and notifies the customer's own system (such as a CRM) through a signed webhook.

The hard part is staying correct when things go wrong: events arrive twice, late or out of order, and customer systems go down. This project focuses on that.

**Stack:** Node.js 24, NestJS 12, TypeScript, MongoDB, Redis + BullMQ. Everything runs on free tiers or local Docker.

Not running it? Skip to [How it works](#how-it-works) and [See it in action](#see-it-in-action), which shows real API responses. The reasons behind each choice are in **[DECISIONS.md](DECISIONS.md)**, and the dashboard is in a [separate repository](https://github.com/Afsalkp7/rana-callops-ai).

## Run it locally

Requires Node.js 24 and Docker.

```bash
git clone https://github.com/Afsalkp7/rana-callops-ai-be.git backend
cd backend
npm ci
cp .env.example .env

docker compose up -d
# First run only, once MongoDB is healthy (transactions need a replica set):
docker compose exec mongodb mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"mongodb:27017"}]})'
```

Set these in `.env`; the other defaults work locally:

| Variable | Value |
|---|---|
| `JWT_SECRET` | Random secret, at least 32 bytes |
| `WEBHOOK_ENCRYPTION_KEY` | 64 hex characters; keep it stable, or stored webhook secrets become unreadable |
| `SEED_ADMIN_ENABLED` | `true` for the first run, then `false` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin login; password at least 12 characters |

Generate each secret with `openssl rand -hex 32`.

```bash
npm run start:dev
```

- API: <http://localhost:4000/api/v1>
- Health: <http://localhost:4000/api/v1/health>
- Swagger (all endpoints): <http://localhost:4000/docs>

### Run the tests

```bash
docker run -d --name callops-test-redis -p 127.0.0.1:6380:6379 redis:7.4-alpine
cp .env .env.test
```

In `.env.test`, change the database name in `MONGODB_URI` from `callops` to `callops_test`, set `REDIS_PORT=6380` and keep `SEED_ADMIN_ENABLED=true`. Then:

```bash
npm run test:e2e
```

## How it works

```mermaid
flowchart LR
    P[Phone provider] -->|Call completed| API[CallOps API]
    API -->|Save call, usage<br/>and delivery together| M[(MongoDB)]
    M --> W[Background worker<br/>via Redis queue]
    W -->|Signed webhook| C[Customer system]
    W -.->|Failed: retry,<br/>then dead letter| M
```

| Problem | What CallOps does |
|---|---|
| The same call is sent twice, even at the same moment | Stores and counts it once |
| An event arrives late or out of order | Adds it to the day the call completed |
| The customer's system is down | Retries with growing delays, then moves the delivery to a dead-letter list for manual replay |
| The server crashes during processing | Saves everything or nothing; unfinished deliveries are picked up again |
| One customer tries to read another's data | Returns 404 |

## See it in action

These are real responses from the API, shortened for reading.

**1. The provider sends a completed call**

```http
POST /api/v1/webhooks/provider/call-completed
x-provider-key: <workspace provider key>

{
  "eventId": "evt-1",
  "callId": "call-1",
  "eventType": "call.completed",
  "direction": "inbound",
  "durationSeconds": 120,
  "startedAt": "2026-12-15T10:00:00Z",
  "completedAt": "2026-12-15T10:02:00Z"
}
```

The call is saved and a webhook is waiting to be sent:

```json
{
  "message": "Call processed successfully",
  "duplicate": false,
  "delivery": { "id": "c230ee57-5b49-4d78-ab9b-f47bf0992d3b", "status": "pending" }
}
```

**2. The provider sends the same call again, with a new event ID (`evt-2`)**

```json
{ "message": "Call already processed", "duplicate": true }
```

**3. Usage still shows one call**

```json
{ "totalCalls": 1, "totalDurationSeconds": 120, "inboundCalls": 1, "outboundCalls": 0 }
```

**4. Another customer's calls are requested**

```json
{ "statusCode": 404, "message": "Workspace not found" }
```

## Test results

All 53 tests pass (last run: 16 December 2026), using a real MongoDB database. Customer responses are simulated, and the worker is called directly instead of through the Redis queue.

| Area | Tests | Examples |
|---|---:|---|
| Webhook reliability | 15 | Retry, backoff, dead letter, replay, two workers competing for one delivery |
| Tenant isolation | 12 | One customer cannot read or change another's data |
| Usage totals | 10 | Late, out-of-order and duplicate events |
| Duplicate calls | 8 | Five identical requests at the same time |
| Webhook signatures | 6 | Changed payload, wrong secret |
| Health | 2 | MongoDB and Redis are reachable |

The code is in [test/](test/).

## What is not finished

- Workspace API keys are created, but no endpoint uses them yet.
- There is no rate limiting or key rotation.
- Usage is counted, but there is no billing or invoicing.
