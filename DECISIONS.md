# Architecture and Decisions

## Architecture

```mermaid
flowchart LR
    P[Phone provider] -->|Provider key| API[NestJS API]
    F[Next.js dashboard] -->|JWT| API
    API -->|One transaction:<br/>call + usage + delivery| M[(MongoDB)]
    M -->|Polled every 5 s| D[Dispatcher]
    D --> Q[Redis / BullMQ]
    Q --> W[Worker]
    W -->|Signed POST| C[Customer system]
    W -->|Result| M
```

1. The provider posts a completed call. The API identifies the workspace from the provider key.
2. One MongoDB transaction saves the call, updates daily usage and creates a delivery record. The API then responds, without waiting for the customer's system.
3. The dispatcher finds due deliveries and queues them. The worker sends the webhook and records the result.

The API, dispatcher and worker run in one Node.js process.

| Collection | Holds | Unique by |
|---|---|---|
| `users` | Logins and platform role | Email |
| `workspaces` | Tenant, hashed keys, webhook settings | Slug, key hashes |
| `workspace_members` | User's role in a workspace | User + workspace |
| `calls` | Completed calls | Workspace + provider + call ID |
| `usage` | Daily totals | Workspace + UTC date |
| `webhook_deliveries` | Payload, status, attempts | Delivery ID; workspace + call + event type |

## Decisions

### 1. Identify a call by its call ID, not its event ID
**Why:** Providers can resend the same call under a new event ID. A unique index on workspace + provider + call ID also stops concurrent duplicates.
**Trade-off:** The first version wins; later corrections to a call are ignored.

### 2. Save call, usage and delivery in one transaction
**Why:** A crash can never leave a call uncounted, or counted without a delivery.
**Trade-off:** MongoDB must run as a replica set, even locally.

### 3. Use MongoDB as the outbox and Redis only to run jobs
**Why:** Writing to MongoDB and then Redis could lose a webhook if the second write failed. With the delivery already in MongoDB, a Redis outage only delays it.
**Trade-off:** Polling adds up to about 5 seconds of delay.

### 4. Count usage by completion date, in UTC
**Why:** Late and out-of-order events still land on the correct day. Stored daily totals keep reports fast.
**Trade-off:** Days do not follow each workspace's local timezone.

### 5. Deliver at least once, using leases
**Why:** A worker claims a delivery for 120 seconds. If it crashes, the dispatcher recovers the delivery, and a stale worker cannot overwrite the newer result.
**Trade-off:** A customer may receive the same webhook twice, so they must deduplicate on `X-Webhook-Id`.

### 6. Retry with exponential backoff, then dead-letter
**Why:** Short outages recover on their own, and permanent failures stop retrying. Defaults are 5 attempts starting at 2 seconds, configurable per workspace and capped at 1 hour between attempts.
**Trade-off:** After the last attempt, an owner or admin must replay the delivery. Replay reuses the same delivery ID and payload and never changes usage.

### 7. Share one database, scoped by workspace
**Why:** It is simpler to run than a database per tenant. Guards check membership, queries filter by workspace, and another tenant's data returns 404 so its existence is not revealed.
**Trade-off:** Isolation depends on application code, so it is covered by dedicated tests.

### 8. Use a separate credential for each purpose

| Credential | Used for | Stored as |
|---|---|---|
| Password + JWT | Dashboard users | bcrypt hash (password) |
| Provider key | Receiving calls | SHA-256 hash |
| Webhook secret | Signing webhooks (HMAC-SHA256) | AES-256-GCM encrypted, because signing needs the original |

### 9. Treat customer webhook URLs as untrusted
**Why:** A URL could point at our internal network (SSRF). The worker rejects non-public IPs, connects only to the address it checked, and does not follow redirects.
**Trade-off:** Webhooks cannot be sent to private or local addresses.

## Known limits

- Workspace API keys are generated, but no endpoint accepts them yet.
- There is no rate limiting, refresh token or key rotation.
- Plain HTTP webhook URLs are accepted; use HTTPS in production.
- The Redis connection supports host and port only, with no password or TLS.
- `WEBHOOK_MAX_ATTEMPTS`, `WEBHOOK_BACKOFF_DELAY`, `WEBHOOK_TIMEOUT` and `WEBHOOK_DISPATCH_INTERVAL_MS` are in `.env.example` but unused. Retry settings come from the workspace, and the polling interval is fixed in code.
