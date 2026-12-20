# Vigil

> **Know before your users do.**

[![CI](https://github.com/nayanrk261/vigil/actions/workflows/ci.yml/badge.svg)](https://github.com/nayanrk261/vigil/actions/workflows/ci.yml)

Vigil is a full-stack uptime monitor. It schedules HTTP checks, opens and tracks incidents after configurable failure thresholds, shows uptime and response-time analytics, and dispatches webhook or email alerts to project teams.

## Live demo

- Client: **TODO: add deployed Vercel URL**
- API: **TODO: add deployed Render URL**
- Demo login: **TODO: add a non-sensitive demo account note or state that registration is open**

## Features

- Project workspaces with admin, lead, and developer roles and an optional GitHub repository link.
- Scheduled HTTP monitoring, pause/resume controls, retained check history, and UTC-aligned charts.
- Incident lifecycle: open, acknowledged, monitoring, resolved, and reopened, with assignment, notes, and a chronological timeline.
- Webhook and email alert rules with ownership controls, severity filters, deduplication, retries, and delivery logs.
- 24-hour and 7-day dashboards with uptime, successful-check response time, active incidents, resolved incidents, and MTTR.
- Registration password policy: 10–72 bytes, a normalized common-password denylist, weak-root and keyboard-sequence checks, full-email rejection, and local-part rejection only when the local part has at least four characters. Login deliberately continues accepting older passwords.
- First-run checklist, accessible five-step guided tour, responsive layouts, relative times, toasts, skeletons, and useful empty states.

## Architecture

```text
React + Vite client
        |
        | HTTPS /api/v1
        v
Express API ---- auth, projects, services, incidents, alerts, dashboard
    |   |
    |   +---- in-process scheduler (10-second tick, batches of 10)
    |                         |
    |                         +---- monitored HTTP services
    |
    +---- MongoDB (projects, services, checks, incidents, alert rules/deliveries)
    |
    +---- alert dispatcher ---- webhook targets
                         \----- SMTP email
```

## Tech stack

- Client: React 19, React Router, Vite, Tailwind CSS, Recharts.
- Server: Node.js 20+, Express 5, Mongoose, MongoDB, Zod, JWT, bcrypt, Axios, node-cron.
- Security and operations: Helmet, CORS allowlist, express-rate-limit, Morgan, environment validation, graceful shutdown.
- Testing and CI: Jest, Supertest, mongodb-memory-server, GitHub Actions.

## Screenshots

| View | Preview |
| --- | --- |
| Dashboard overview and response-time chart | ![Overview](docs/screenshots/overview.png) |
| Incident timeline and actions | ![Incident timeline](docs/screenshots/incident-timeline.png) |
| Services and recent checks | ![Services](docs/screenshots/services.png) |
| Five-step guided tour | ![Guided tour](docs/screenshots/tour.png) |

The image paths are ready; add the four screenshots before publishing the project portfolio.

## Getting started

Requirements: Node.js 20+ and MongoDB.

```bash
cd server
npm install
npm run dev
```

In another terminal:

```bash
cd server
npm run fake-service
```

And for the client:

```bash
cd client
npm install
npm run dev
```

Configure the server using these variable names: `NODE_ENV`, `PORT`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `TRUST_PROXY`, `GLOBAL_RATE_LIMIT_WINDOW_MS`, `GLOBAL_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX`, `CHECK_RETENTION_DAYS`, `ALERT_DELIVERY_RETENTION_DAYS`, `ALERT_HMAC_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and the optional `MAILTRAP_*` development variables. In production, set the client variable to the full API base URL, for example `VITE_API_URL=https://your-api.onrender.com/api/v1`; without it, development uses `/api/v1` through Vite's proxy.

## API overview

All paths are under `/api/v1`. “Member” means any admin, lead, or developer in that project. An authenticated non-member receives `404` for a project rather than learning that it exists.

| Method | Path | Allowed roles |
| --- | --- | --- |
| POST | `/auth/register` | Public |
| POST | `/auth/login` | Public |
| GET | `/auth/me` | Authenticated |
| POST | `/projects` | Authenticated; creator becomes admin |
| GET | `/projects` | Authenticated; own memberships only |
| GET | `/projects/:projectId` | Member |
| PATCH | `/projects/:projectId` | Admin |
| POST | `/projects/:projectId/members` | Admin |
| PATCH | `/projects/:projectId/members/:userId` | Admin |
| DELETE | `/projects/:projectId/members/:userId` | Admin |
| POST | `/projects/:projectId/services` | Admin |
| GET | `/projects/:projectId/services` | Member |
| GET | `/projects/:projectId/services/:serviceId` | Member |
| PATCH | `/projects/:projectId/services/:serviceId` | Admin |
| GET | `/projects/:projectId/services/:serviceId/checks` | Member |
| GET | `/projects/:projectId/incidents` | Member |
| GET | `/projects/:projectId/incidents/:incidentId` | Member |
| POST | `/projects/:projectId/incidents/:incidentId/ack` | Admin, lead, developer |
| POST | `/projects/:projectId/incidents/:incidentId/assign` | Admin, lead, developer |
| POST | `/projects/:projectId/incidents/:incidentId/notes` | Admin, lead, developer |
| POST | `/projects/:projectId/incidents/:incidentId/resolve` | Admin, lead, developer |
| POST | `/projects/:projectId/incidents/:incidentId/reopen` | Admin, lead, developer |
| POST | `/projects/:projectId/alert-rules` | Member; rule belongs to creator |
| GET | `/projects/:projectId/alert-rules` | Admin sees all; others see their own |
| PATCH | `/projects/:projectId/alert-rules/:ruleId` | Admin or rule owner |
| DELETE | `/projects/:projectId/alert-rules/:ruleId` | Admin or rule owner |
| GET | `/projects/:projectId/summary` | Member |
| GET | `/projects/:projectId/services/:serviceId/stats` | Member |
| GET | `/health` | Public; mounted before rate limiters |

## Design decisions

- **Roles without project enumeration.** Project loading returns `404` to non-members. Known members then receive `403` when their role cannot perform an action. Service/project/member mutations are admin-only; operational incident actions are available to all members.
- **Private alert rules.** Admins can manage all rules. Leads and developers list only rules they own and can update or delete only those rules.
- **One active incident.** A MongoDB partial unique index on `service` where `isActive: true` is the final concurrency guard. The OPEN path catches duplicate-key `11000`, treats the losing attempt as a no-op, and keeps check processing healthy.
- **State machine and counters.** A service opens an incident after its configured failure threshold. Two consecutive successes (`RECOVER_AFTER`) move an open or acknowledged incident to monitoring; five (`STABLE_AFTER`) resolve it. A failed check resets the success counter; once the service reaches its failure threshold while monitoring, the incident reopens. Manual resolution closes the incident but does not pause the service or scheduler, so later failures may open another incident.
- **SSRF defense.** Credential-bearing URLs are always rejected. Production also blocks loopback, private, link-local, multicast, and reserved IP ranges, resolves hostnames before requests, rejects any unsafe answer, and pins the request lookup to the validated DNS answers to reduce DNS-rebinding risk. Redirects are disabled.
- **Webhook delivery.** A stable event key and unique delivery records suppress repeated dispatch of the same incident event. Network errors, timeouts, `429`, and `5xx` responses retry up to three attempts; other `4xx` responses stop after one. Delivery failure is isolated from incident state changes.
- **Bounded retention.** Checks have a TTL index with a seven-day default. Alert delivery logs default to 30 days.
- **Scheduler.** One in-process cron tick runs every ten seconds. It atomically claims due, active services, processes them in batches of ten, and prevents overlapping ticks in one process. This is simple for one API instance but is not a distributed job system.
- **Dashboard semantics.** Uptime counts all checks; average response time counts successful checks only. MTTR averages `resolvedAt - openedAt` for incidents whose current `resolvedAt` falls in the requested rolling window. Reopening clears `resolvedAt`, and a later resolution measures from the original `openedAt`, so reopened time is included. Service-stat buckets are UTC hour/day aligned; the final current-hour/current-day bucket is intentionally partial, and empty buckets return null metrics.
- **HTTP hardening.** Production uses a CORS origin allowlist, per-IP global and auth rate limits, a 10 kB JSON body cap, Helmet, validated startup environment, database-aware health status, and graceful SIGINT/SIGTERM shutdown. Successful logins do not consume the failed-login limit; registration requests do.

## Testing

Current local counts are **20 unit suites / 152 tests** and **1 integration suite / 8 tests**.

```bash
cd server
npm test
npm run test:integration
npm run qa:api
npm run qa:resilience
```

The fast Jest suite uses mocked persistence. The integration suite starts a real in-memory MongoDB, synchronizes indexes, and proves authentication, role boundaries, incident transitions and concurrency, webhook retry/deduplication behavior, real dashboard aggregation, TTL/partial indexes, and validation behavior. The QA scripts target a running development/test API, generate unique `qa-` data, never print tokens, and refuse non-local targets unless `QA_CONFIRM=yes` is explicitly set.

Client checks:

```bash
cd client
npm run lint
npm run build
```

## Known limitations

- Rate limits are per IP and stored in process memory, not per user or shared across replicas.
- Render's free tier blocks SMTP, so production email needs different hosting or an HTTP email provider.
- The scheduler and alert dispatcher run inside the API process; horizontal scaling needs coordinated workers.
- The initial client JavaScript is 310.82 kB (94.95 kB gzip); the lazy Recharts chunk is another 409.70 kB (115.36 kB gzip) when the chart is opened.

## What I would build next

1. Resend HTTP email delivery for platforms that block SMTP.
2. Per-user and shared Redis-backed rate limiting.
3. Multi-region monitoring probes with region-aware incident evidence.
4. A Redis-backed scheduler and dedicated worker fleet with leases and idempotent jobs.
5. Public status pages with component history and subscriber notifications.

See [DEPLOYMENT.md](DEPLOYMENT.md) for Atlas, Render, Vercel, monitoring, and troubleshooting instructions.
