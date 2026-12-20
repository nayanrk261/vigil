# Vigil interview notes

## Why a partial unique index?

Application checks alone race: two failed checks can both observe “no incident” and insert. The database index allows only one document per service where `isActive` is true, while preserving any number of resolved historical incidents. It is the last line of defense under concurrency.

## Why return 404 to non-members?

Returning 403 would confirm that a guessed project ID exists. Project loading deliberately returns 404 to outsiders. Once membership is established, a member with the wrong role gets 403, which gives useful feedback without leaking projects.

## How do the state machine and success counter work?

Repeated failed checks move the service to down and open one incident at its failure threshold. Two consecutive successful checks move open/acknowledged to monitoring; five consecutive successes resolve it. Every failed check resets consecutive successes. While monitoring, a single failure resets progress, but the incident reopens only when the service reaches its failure threshold again.

## Why catch duplicate-key 11000 on OPEN?

Parallel evaluators may race even after both read no active incident. The partial index picks one winner. The loser catches MongoDB's `11000` and returns a no-op instead of turning an expected concurrency race into a scheduler failure.

## What are the SSRF defenses and DNS pinning?

URLs must be HTTP(S) and may never contain credentials. Production rejects literal private, loopback, link-local, multicast, and reserved addresses. For hostnames, Vigil resolves all answers, rejects the target if any answer is unsafe, and supplies Axios a lookup function pinned to those validated answers. Redirects are disabled, preventing a public URL from redirecting into the private network.

## How are webhook exactly-once behavior and retries handled?

Each incident event gets a deterministic key based on incident, event, timeline length, and event time. Existing delivery records suppress normal duplicate dispatch, and a unique `(rule, eventKey, attempt)` index prevents duplicate logs. Network errors, timeouts, 429, and 5xx retry up to three attempts with backoff; other 4xx responses get one attempt. Delivery happens outside the incident transition, so alert failure cannot block incident state.

## Why put a TTL on checks?

Checks are high-volume operational data. A seven-day TTL keeps charts useful while bounding storage automatically and avoiding a separate cleanup job. Aggregated long-term reporting would be stored separately before expiry in a larger system.

## What are the scheduler limits, and how would it scale?

The API process ticks every ten seconds, atomically claims due services, and checks batches of ten concurrently. A local overlap flag prevents two ticks in one process. For scale, I would enqueue idempotent check jobs in Redis, use leased worker claims, separate probe workers by region, and keep scheduling independent from web replicas.

## Why does MTTR include reopened time?

Reopening clears `resolvedAt` but preserves the original `openedAt`. The final resolution therefore measures the full customer-impact episode, including a premature recovery and regression, rather than making recovery look artificially fast.

## Why were mocked tests not enough?

Mocks validate orchestration but cannot prove MongoDB aggregation semantics, index definitions, duplicate-key races, TTL configuration, population behavior, or real uniqueness under parallel inserts. The in-memory MongoDB tests exercise those boundaries and specifically protect dashboard calculations, one-active-incident concurrency, role-filtered queries, real indexes, and webhook delivery records.
