# ROW scaling plan: 500 users to 1,000,000 (first draft)

Date: 10 Dec 2026. Draft from the code and infra review (`qa/scale-review.md`, finding ids PERF-001 to PERF-031). Section 4 holds the load figures measured on 10 and 11 Dec; only three load levels were run, so the phase targets below are still predictions.

## 1. Where we are

- One Windows Server (IIS under Plesk) runs the API (in-process), the admin Next.js site (one node process), MySQL 9.x (max_connections 300), 6 worker programs, the club and district sites, and other sites.
- Database: 182 MB, 441 tables. Small. Today's limits are round trips and single-server capacity, not data size.
- Earlier live test (5 Dec, `row/HANDOFF.md:50-52`): fine to 50 users, 2% errors at 100, 3.8% errors and p95 14 s at 250, about 97 requests/second at the top, `/api/health` slow as well.
- The API cannot run as two instances yet (PERF-003, PERF-011, PERF-012).

## 2. Assumptions and arithmetic

These are planning assumptions, not measurements. Replace them with real usage data as soon as there is any.

| Assumption | Value | Why |
|---|---|---|
| Registered members | 1,000,000 | The target. About 25,000 clubs at 40 members each, about 550 districts. |
| Daily active users | 10% = 100,000 | Members open the app for meetings, events and dues, not daily. Club and district admins (about 80,000 at 3 per club plus district teams) are the heavy users. |
| Peak concurrent users | 10% of daily actives = 10,000 (1% of registered) | Evening club-meeting hours and month-end reporting. |
| Page views per active user | 1 every 30 seconds | Admin form and report work. |
| API calls per page view | 15 today (27 on a club admin hard load), target 8 after Phase 1 | PERF-002, PERF-014. |
| Peak factor | 2x the average | Month-end reports, district-wide emails with links. |

Requests per second at 10,000 concurrent users:

- Today's call pattern: 10,000 x (1 / 30) x 15 = 5,000 requests/second average, 10,000 at peak.
- After Phase 1 (8 calls per view): 10,000 x (1 / 30) x 8 = 2,667 average, about 5,300 at peak.
- Design target for Phase 3: 5,000 requests/second sustained with headroom to 8,000.

Against the 97 requests/second seen on 5 Dec that is a gap of 50x to 100x. About half of it closes by doing less work per page (Phase 1); the rest needs more machines (Phases 2 and 3).

SQL load: a club admin page view is an estimated 150 to 200 statements today (PERF-002, PERF-004). At 5,000 requests/second with 5 statements per request the database sees about 25,000 statements/second, mostly reads. That needs caching plus read replicas, not sharding (see Phase 3).

Data size: unknown per member until measured on `row_production`. The orchestrator should record bytes per member and the growth of `audit_log`, `email_log` and the push log tables. Planning figure for 1,000,000 members: 50 to 150 GB including logs, with the log tables as the largest part.

Intermediate targets:

| Phase | Registered | Peak concurrent | Requests/second (peak) |
|---|---|---|---|
| Today | 100 to 500 | under 50 | under 97 (measured) |
| After Phase 1 | up to 10,000 | 500 | 300 |
| After Phase 2 | up to 150,000 | 2,000 | 1,200 |
| After Phase 3 | 1,000,000 | 10,000 | 5,000 to 8,000 |

## 3. Target SLOs

| SLI | Target | Measured at |
|---|---|---|
| Read latency (GET), p95 | under 300 ms | Load balancer or CDN edge logs |
| Read latency, p99 | under 1 s | Same |
| Write latency (POST / PUT / DELETE), p95 | under 800 ms | Same |
| Error rate (5xx and timeouts; 429 counted apart) | under 0.1% | Same |
| Availability | 99.5% in Phase 2, 99.9% in Phase 3 | External uptime probe on `/api/health` |
| Background email start delay | under 2 minutes at p95 | Queue age metric (Phase 2) |
| Restore from backup | under 4 hours, data loss under 15 minutes (Phase 3) | Quarterly restore drill |

Dashboard and report endpoints get their own budget (p95 under 1.5 s) until PERF-002 and PERF-007 are fixed; after that they fall under the read target.

## 4. Measured ceiling

Measured on the test site (same server and database as the live site) on 10 and 11 Dec 2026 with k6. Full tables: `qa/load-test-results.md`. Load testing was stopped on 11 Dec at the owner's instruction and must not be restarted unless the owner asks; the server is shared with the live site.

Only three load levels were measured. Each "set" is one module as one login, with every simulated user loading that module's read calls at the same moment.

| Users at the same moment | Sets run | Requests | 503 from the web server queue | 429 rate limited | No answer | Clean sets (under 1% errors, p95 under 5 s) | Site down after a set |
|---|---|---|---|---|---|---|---|
| 20 | 1 | 400 | 0 | 0 | 0 | 1 of 1 | 0 |
| 500 | 218 | 1,473,543 | 171,769 | 69,332 | 6,370 | 27 of 218 | 0 |
| 1,000 | 218 | 2,911,399 | 492,397 | 140,829 | 92,439 | 20 of 218 | 5 |

| Question | Answer |
|---|---|
| Highest level measured with no errors | 20 users at the same moment (one module, 400 requests). |
| Where it breaks | Not known. It is somewhere between 20 and 500. No level between them was run, so the real ceiling is not measured. |
| At 500 | Most modules fail: 157 of 218 sets had over 5% errors. The site stayed up. |
| At 1,000 | 174 of 218 sets had over 5% errors and the site went down after 5 sets. |
| First resource to saturate | The IIS application pool request queue. Every failure replayed with logging was `503 Service Unavailable` from `Microsoft-HTTPAPI/2.0`, the Windows HTTP layer in front of IIS. The API process did not crash. |
| Requests/second, p50 / p95 / p99 per step, server CPU, MySQL threads | Not recorded as a stepped series. Per-set p95 is in `qa/load-test-results.md`. |
| Whether the load generator was the limit | Not checked with a second generator. |

What this means for the plan: the "Today" row in section 2 (100 to 500 users, under 50 at once) is consistent with the one clean measurement at 20, and nothing measured supports more than that. A stepped run (50, 100, 150, 200, 300) on a server that is not shared with the live site is the missing measurement.

Things still worth checking in a future run on a separate server, because the code review cannot settle them:

- Whether the errors are connection pool timeouts (PERF-005): look for MySqlConnector pool timeout exceptions in the API log.
- Whether the load generator is the limit: `kb/tools/live_load_test.py` is one Python process on one PC; a ceiling near 100 requests/second with a slow `/api/health` can also come from the client or the network path. Compare with a second generator or a different tool.
- Whether responses are compressed (`Content-Encoding` header) and what the IIS app pool settings are (idle timeout, queue length, recycling).

## 5. Phase 1: quick wins on the current stack

Goal: up to 10,000 registered users, 500 concurrent, 300 requests/second, with the SLOs met. No new architecture. Everything here is ordinary code and config in the existing projects.

| # | Work | Findings | Effort (person-days) |
|---|---|---|---|
| 1 | Global page-size clamp (one action filter: page >= 1, pageSize / limit <= 100) | PERF-009 | 1 |
| 2 | Authorisation: cache allow/deny per (member, scope) for 30 to 60 s; one query on one connection; no nested connection opens | PERF-004, PERF-005 | 4 |
| 3 | Memory cache for rotary years, modules, menu switches, year-table list, available years; cache headers on them | PERF-006, PERF-013 | 3 |
| 4 | Club and district dashboards: load only the open tab, 60 s server cache per (club or district, year), month and per-club loops turned into grouped queries | PERF-002, PERF-007 | 9 |
| 5 | Index migration (16 proposed indexes) with EXPLAIN on the prod copy and a down script | PERF-016 | 3 |
| 6 | Member list: scope, capped page, count on page 1 only | PERF-008 | 2 |
| 7 | Client cache (TanStack Query) for the 10 shell lookups; remove the duplicate shell calls | PERF-014 | 5 |
| 8 | Response compression, Cache-Control on uploads, upload buffering default | PERF-019, PERF-020, PERF-024 | 1.5 |
| 9 | Pool settings in the connection string; time-zone callback only on new or reset connections | PERF-017 | 1.5 |
| 10 | Global per-member rate limit; ForwardedHeaders:KnownNetworks set before any proxy or CDN goes in front | PERF-015 | 2 |
| 11 | Scheduled email sender: atomic claim before sending | PERF-003 | 2 |
| 12 | Migrations as a deploy step, `Database:SkipInit=true`, app pool always running, stdout logging off | PERF-026, PERF-030 | 2.5 |
| 13 | CDN in front of the admin static assets and uploads (`/_next/static` immutable) | PERF-020, PERF-022 | 2 |
| 14 | MySQL moved to its own server; nightly backup copied off the box and one test restore | PERF-001 | 4 |
| 15 | Liveness endpoint without a database call | PERF-028 | 0.5 |
| 16 | Re-run the load test after each batch; fix what it shows | all | 6 |
| | Total | | about 49 |

- Calendar: 4 to 5 weeks for 2 to 3 developers. Items 13 and 14 wait on hosting purchase and DNS, so start those orders in week 1.
- Order: 1, 2, 9, 3 first (they change the measured ceiling most for the least work), then 4, 5, 7, then the rest.
- Added monthly cost: about USD 150 to 300. One more server for MySQL (8 vCPU, 32 GB, SSD: 80 to 200), CDN plan (0 to 25), off-box backup storage (10 to 30), uptime probe (0 to 20). The current server cost stays as it is.
- Exit check: 500 virtual users for 30 minutes with p95 read under 300 ms, p95 write under 800 ms, errors under 0.1%.

## 6. Phase 2: architecture for horizontal scale

Goal: up to 150,000 registered users, 2,000 concurrent, 1,200 requests/second, and no single point of failure in the web tier. Start when Phase 1 is done and usage is past about 5,000 registered users or the Phase 1 ceiling is within 2x of real peak load.

| # | Work | Findings | Effort (person-days) |
|---|---|---|---|
| 1 | Redis: login lockout, rate-limit counters, the short caches (trial lock, subscription, features, authorisation), SignalR backplane | PERF-011, PERF-015 | 9 |
| 2 | Uploads to object storage (S3-compatible) behind the CDN: write path, one-time copy of `wwwroot` media, URLs kept; Data Protection key ring in shared storage | PERF-012 | 13 |
| 3 | Jobs out of the web process: one worker service hosting the 35 jobs with a per-job leader lock (MySQL `GET_LOCK`, already used in `EventsLinkService.cs:300`); web instances run with `BackgroundJobs:Enabled=false` | PERF-003 | 9 |
| 4 | Durable queue for mass email, scheduled email, large exports, imports, PDF conversion, Rotary.org refresh. A MySQL queue table claimed by the worker is enough at this size; status endpoints for the UI | PERF-010, PERF-025 | 15 |
| 5 | Two or more API instances and two admin instances behind a load balancer; health probes; zero-downtime deploy (drain one instance at a time) | PERF-001, PERF-022 | 10 |
| 6 | Read replica; dashboards, reports, exports and search read from it (a second connection string in `RowDb`) | PERF-007, PERF-018 | 8 |
| 7 | Client cache rolled out module by module; code-split the heavy libraries | PERF-014, PERF-021 | 15 |
| 8 | Translation and other third-party calls off the request path, with timeouts and a circuit breaker | PERF-027 | 3 |
| 9 | Structured logs to a central store, request metrics (rate, errors, duration), alerts on the SLOs, queue age and pool usage | section 8 | 7 |
| 10 | Load test at 2,000 virtual users, soak test of 4 hours, failover test (kill one API instance, promote the replica) | all | 10 |
| | Total | | about 99 |

- Calendar: 10 to 12 weeks for 2 to 3 developers, plus gated waits for the hosting account and storage migration windows.
- Windows or Linux: the API is .NET and can move to Linux, which removes the Windows licence per instance. `PleskService` and `IisAppPoolRecycler` (`Program.cs:274`, `:602`) tie club-site provisioning to the Plesk box, so keep that one Windows server for the club and district sites and provisioning, and run the scaled API tier wherever is cheapest. Decide this at the start of Phase 2.
- Monthly cost (cloud or VPS list prices, rough): about USD 1,000 to 1,600.

| Item | Size | USD / month |
|---|---|---|
| API instances | 2 x 4 vCPU, 16 GB | 200 to 300 |
| Admin (Next.js) instances | 2 x 2 vCPU, 4 GB | 60 to 100 |
| Load balancer | managed | 20 to 60 |
| MySQL primary + 1 replica | 8 vCPU, 32 GB each, SSD, managed or self-run | 400 to 600 |
| Redis | 2 GB, managed | 30 to 60 |
| Worker host | 4 vCPU, 8 GB | 60 to 120 |
| Object storage + CDN | 200 GB stored, 1 TB out | 30 to 80 |
| Logs, metrics, alerts | hosted, small plan | 50 to 150 |
| Backups (off-site, 30 days) | | 30 to 60 |
| Existing Plesk server (club sites, provisioning) | as today | as today |

- Exit check: 2,000 virtual users for 4 hours within the SLOs; one API instance killed mid-test with no user-visible errors beyond in-flight requests; a mass email of 5,000 recipients survives a worker restart without duplicates.

## 7. Phase 3: one-million ready

Goal: 1,000,000 registered, 10,000 concurrent, 5,000 to 8,000 requests/second, 99.9% availability. Start when usage passes about 100,000 registered users or Phase 2 capacity is within 2x of real peak.

| # | Work | Effort (person-days) |
|---|---|---|
| 1 | Autoscaling API tier (4 to 12 instances on CPU and request rate) on a managed container service or VM scale set. Kubernetes only if the team already runs it; nothing here needs it | 15 |
| 2 | Database: larger primary with high availability, 2 read replicas, connection limits per instance sized to the server (instances x pool <= 60% of max_connections) | 8 |
| 3 | Monthly partitioning and archival for the log tables (`audit_log`, `email_log`, push logs, login audit); retention rules | 8 |
| 4 | Per-tenant (district and club) rate limits and quotas in Redis; fair queueing so one district's bulk job cannot delay the rest | 5 |
| 5 | Search: FULLTEXT first for member, club and global search; a search service only if FULLTEXT misses the read target | 8 |
| 6 | Tracing (OpenTelemetry) across API, worker and database; SLO dashboards and burn-rate alerts; on-call rota and runbooks | 12 |
| 7 | Disaster recovery: point-in-time recovery, warm standby database in a second zone, quarterly restore drill with the time recorded | 10 |
| 8 | Security hardening for scale (section 8) | 16 |
| 9 | Load test at 10,000 virtual users, 24-hour soak, failure drills (database failover, Redis loss, queue backlog) | 15 |
| | Total without sharding | about 97 |
| 10 | Contingency: sharding by district (district id to shard map, per-shard connection strings in `RowDb`, cross-district reports from a reporting copy) | 40 to 60, only if triggered |

- Sharding is a contingency, not the plan. The workload is read-heavy and tenant-scoped; with caching, replicas and log partitioning one primary of 32 vCPU should carry it. Trigger to start item 10: primary CPU above 60% sustained at peak after query fixes, write latency p95 above 800 ms, or data above 500 GB. Year-wise project tables already exist (`YearTableResolver.cs`), so the code has a precedent for routing by a key.
- Multi-region: only if needed. Users are spread over the countries of the 8 UI languages, so first serve static assets and uploads from the CDN edge and measure API latency by country. Add a regional read replica and API tier only where p95 stays above the target because of distance.
- Calendar: 10 to 12 weeks for 2 to 3 developers, without the contingency.
- Monthly cost, rough: about USD 7,000 to 10,000 at full load, lower while usage grows into it.

| Item | Size | USD / month |
|---|---|---|
| API instances | 6 to 12 x 4 vCPU, 16 GB (autoscaled, average 8) | 900 to 1,500 |
| Admin instances | 4 x 2 vCPU, 4 GB | 150 to 250 |
| MySQL primary, high availability | 32 vCPU, 128 GB | 2,000 to 3,000 |
| MySQL read replicas | 2 x 16 vCPU, 64 GB | 1,500 to 2,000 |
| Redis, high availability | 8 to 16 GB | 200 to 400 |
| Worker hosts + queue | 3 x 4 vCPU | 250 to 400 |
| Object storage + CDN | 2 TB stored, 5 TB out | 300 to 600 |
| WAF and DDoS plan | business tier | 200 to 250 |
| Logs, metrics, tracing | 1,000,000-user volume | 500 to 1,000 |
| Backups and warm standby | | 500 to 1,000 |

Email, push and SMS provider charges are not included: they scale with messages sent, not with servers.

- Exit check: 10,000 virtual users for 24 hours within the SLOs; database failover under 2 minutes; restore drill inside 4 hours.

## 8. Security hardening that scale needs

Kept to what changes with scale. The security audit covers the rest.

| Item | Phase | Why now | Effort (person-days) |
|---|---|---|---|
| Trusted proxy list (`ForwardedHeaders:KnownNetworks`, `Program.cs:36-40`) set with the CDN and load balancer ranges | 1 | Without it every per-IP limiter sees one address and the 10-a-minute sign-in limit locks everyone out (PERF-015) | in Phase 1 item 10 |
| Global and per-member rate limits; per-tenant limits later | 1, then 3 | 1,765 endpoints have none today | in Phase 1 and Phase 3 |
| WAF and DDoS protection at the CDN edge: managed rules, bot rules on sign-in, OTP and public forms, origin reachable only from the CDN | 1 (basic), 3 (tuned) | One server is trivially overwhelmed; public club and district sites attract crawlers | 4 |
| Secrets vault: connection strings, JWT secret, Brevo, Stripe, Firebase and Rotary.org keys out of per-server `web.config` and `App_Data` files, with rotation | 2 | Secrets copied by hand to each instance do not survive autoscaling | 5 |
| Shared Data Protection key ring with a protected key | 2 | Needed for 2 or more instances (PERF-012) | in Phase 2 item 2 |
| Audit logging: `audit_log` writes off the request path (queue), append-only, copied off the database server, alert on bulk exports and role changes | 2 to 3 | `AuditMiddleware.cs:176-178` inserts inline on every write; at scale it must not slow or lose writes | 5 |
| Login lockout and OTP counters in Redis | 2 | In-memory counters reset on restart and are per instance (PERF-011) | in Phase 2 item 1 |
| Least-privilege database users: API, worker and reporting each with their own login; no schema-change rights for the web login once migrations are a deploy step | 2 | Today the API runs DDL at startup (`Program.cs:664-715`) | 2 |

## 9. Risks and open questions

- The Phase 1 ceiling is a prediction. If the load test shows the server itself is the limit even for `/api/health/live` (no database), Phase 1 items 13 and 14 move to the front and a larger or second web server comes forward from Phase 2.
- Index proposals come from `schema.sql`, which is behind the live schema in at least one place. Run `SHOW INDEX` on the live database before writing the migration.
- 33 of the 35 background jobs were classed by pattern, not read. Each needs a 10-minute check before it runs on more than one host.
- The cost tables use list prices for generic cloud or VPS sizes and exclude the current server, licences already owned, and provider message fees. Get quotes for the chosen host before budgeting.
- Usage assumptions (10% daily actives, 1% concurrent) drive everything in section 2. If members use the mobile app more than assumed, requests/second scale linearly with concurrency.

## 10. Summary

| Phase | Users it carries | Effort (person-days) | Calendar (2 to 3 developers) | Monthly cost (USD) |
|---|---|---|---|---|
| 1. Quick wins | 10,000 registered, 500 concurrent | about 49 | 4 to 5 weeks | current + 150 to 300 |
| 2. Architecture | 150,000 registered, 2,000 concurrent | about 99 | 10 to 12 weeks | 1,000 to 1,600 |
| 3. One-million ready | 1,000,000 registered, 10,000 concurrent | about 97 (plus 40 to 60 if sharding is triggered) | 10 to 12 weeks | 7,000 to 10,000 |
