# ROW scale review (Phase 5, part B: code and infra)

Date: 10 Dec 2026. Read-only review of `row/api`, `row/admin`, `row/database/schema.sql` and the IIS config templates. No request was sent to the live site or database. Machine-readable copy: `qa/scale-review.json`. Plan: `qa/scaling-plan.md`.

## Summary

| Severity | Count |
|---|---|
| Critical | 3 |
| High | 13 |
| Medium | 11 |
| Low | 4 |
| Total | 31 |

What limits the product today, in order:

1. One server does everything (PERF-001). The 5 Dec test topped out near 97 requests/second with errors from 100 users.
2. Each club admin page view costs about 27 API calls and an estimated 150 to 200 SQL statements, because the layout prefetches all 8 dashboard tabs (PERF-002) and nothing is cached on the client or the server (PERF-013, PERF-014).
3. Every club or district request pays 2 to 5 uncached authorisation queries on separate connections (PERF-004), and some code paths hold one pooled connection while asking for another (PERF-005), which can starve a pool of 100 at about 100 requests in flight.
4. The API cannot run as 2 instances yet: jobs, lockouts, rate limits, chat, uploads and keys are all local to the process or disk (PERF-003, PERF-011, PERF-012).

The database is small (182 MB), so most query problems today are about the number of round trips, not slow scans. The scans (PERF-008, PERF-016, PERF-018) start to matter from about 50,000 members.

## Findings

### Critical

#### PERF-001: One Windows server runs the API, the admin site, MySQL, the workers and other sites
- Area: Hosting. Effort: L. Starts to hurt at: 100 concurrent users (already measured).
- Where: `row/api/web.config:8`
- Evidence: API is hosted in-process in IIS (hostingModel="InProcess", row/api/web.config:8); the admin is a single node process behind HttpPlatformHandler (row/admin/web.config:14); MySQL is on the same box. row/HANDOFF.md:50-52 records the 5 Dec live test: fine to 50 users, 2% errors at 100, 3.8% errors and p95 14 s at 250, ceiling near 97 requests/second with /api/health slow too. No second instance, no failover, no CDN.
- Fix: Phase 1: move MySQL to its own server and put a CDN in front. Phase 2: two or more stateless API instances behind a load balancer. See scaling-plan.md.

#### PERF-002: Club admin layout prefetches all 8 dashboard endpoints on every hard load, whichever page is open
- Area: Frontend. Effort: M. Starts to hurt at: 100 to 250 concurrent admins.
- Where: `row/admin/src/contexts/ClubAdminDashboardCacheContext.tsx:134`
- Evidence: Lines 134-145 fire getClubAdminOverview, Foundation, Membership, ServiceProjectsOverview, EGovernance, Communication, Website and Payments together in Promise.allSettled on mount (after getClubAdminAvailableYears at :228). The provider sits in the club admin layout, so every club admin page pays for it. Each endpoint is 15 to 25 sequential SQL statements (ClubAdminDashboardService.cs:185-417 for overview alone, including a 9-query month loop at :323-328). With the shell calls (21 GET functions reachable from the club layout, 6 from the root layout, 4 more on the overview page) this is the "about 27 calls" seen on load, and roughly 150 to 200 SQL statements per page view (estimate from the code, not measured).
- Fix: Fetch only the tab on screen and load the others when opened; add a 60 second server cache per (club, year) on the 8 dashboard endpoints; collapse the month loops into one GROUP BY.

#### PERF-003: 35 background services run inside the web process; the scheduled email sender double-sends with 2 instances
- Area: Jobs. Effort: M. Starts to hurt at: The day a second API instance starts; today on every recycle during a send.
- Where: `row/api/Services/EmailScheduledSendBackgroundService.cs:90`
- Evidence: Program.cs:373-581 registers 35 hosted services in the API process (switch BackgroundJobs:Enabled at :474). EmailScheduledSendBackgroundService.cs:90-97 selects rows WHERE IsSendEmail = 1 AND EmailSentDate IS NULL and only marks them after the whole batch is sent (:111-115, UPDATE at :576), with no claim step, so two instances (or one instance restarted mid-send) send every email twice and reserve credits twice. AnnouncementPushBackgroundService.cs:83-87 shows the safe pattern (UPDATE ... WHERE PushNotificationSent = 0, skip when 0 rows). Hosted in-process in IIS, the jobs also stop whenever the app pool idles or recycles; no AlwaysRunning or preload setting is in the repo.
- Fix: Run jobs in one worker service (set BackgroundJobs:Enabled=false on web instances), add an atomic claim (status pending to sending) to the email sender, then a leader lock or queue for the rest. See the job table in scale-review.md.

### High

#### PERF-004: Authorisation runs 2 to 5 uncached queries, each on its own connection, on every club or district request
- Area: Database. Effort: S. Starts to hurt at: 250 concurrent users.
- Where: `row/api/Services/ScopeWriteGuardMiddleware.cs:71`
- Evidence: For every /api/clubs/{id}/... and /api/districts/{id}/... request (lines 71-83) the middleware calls ReadAllowedCoreAsync (:148-169: club_members count, club district lookup, then AllowedAsync) and AllowedAsync (:189-213), each opening a new connection through RowDb.Connect. MobileJwtRefreshMiddleware.cs:125-129 adds one more query per mobile request. Nothing is cached between requests, while TrialLock.cs:41-47 and FeatureGate.cs:180-187 show the cache pattern already used elsewhere.
- Fix: Cache the allow/deny result per (member, scope, read or write) for 30 to 60 seconds in IMemoryCache (Redis in Phase 2), clear on role change; merge the checks into one query on one connection.

#### PERF-005: A request holds one pooled connection while opening a second one: pool starvation under load
- Area: Connections. Effort: S. Starts to hurt at: 100 requests in flight.
- Where: `row/api/Services/ScopeWriteGuardMiddleware.cs:151`
- Evidence: ReadAllowedCoreAsync keeps conn open (:151-167) while calling AllowedAsync, which opens another (:189). ClubService.GetMembersAsync holds its connection (:400-401) and calls ScopeWriteGuardMiddleware.AllowedAsync (:407) which opens a second. No pool size is set anywhere in the repo, so MySqlConnector uses its default of 100. When about 100 requests each hold one connection and wait for a second, all of them wait until the connect timeout. This is a candidate cause for the errors that start near 100 users in the 5 Dec test; the load test should confirm it (look for pool timeout exceptions in the API log).
- Fix: Pass the open connection into the helper (AllowedAsync(conn, ...)) or finish the check before opening the next connection. No nested RowDb.Connect while one is held.

#### PERF-006: available-years (used by 102 pages) runs 8 DISTINCT scans, an information_schema probe and one query per year table
- Area: Database. Effort: S. Starts to hurt at: 250 concurrent users.
- Where: `row/api/Services/ClubAdminDashboardService.cs:1965`
- Evidence: GetAvailableYearsAsync (:1965-2040) runs DISTINCT fk_year_id over board_of_directors, club_attendance, trf_contributions, club_monthly_reports and membership_dues (:2000-2007), then loops every year table with an EXISTS query (:2016-2020). The table list comes from YearTableResolver.GetAllExistingYearTablesAsync (YearTableResolver.cs:93-112), which joins rotary_year_master to information_schema.tables twice on every call and has 51 call sites, none cached.
- Fix: Cache the year-table list in memory (it changes once a year; clear it in EnsureTablesExist). Cache available years per club for 5 minutes.

#### PERF-007: N+1 queries in the dashboards: one query per club, per month or per year table
- Area: Database. Effort: M. Starts to hurt at: 250 concurrent users; a 150-club district today.
- Where: `row/api/Services/DistrictAdminDashboardService.cs:859`
- Evidence: District e-governance runs one attendance query per club (:859-871, comment says "max 100 clubs/district") after a club list that already has a correlated COUNT per row (:850-851). Month loops: ClubAdminDashboardService.cs:323-328 and :561-566 (9 queries each), DistrictAdminDashboardService.cs:562 and :2166, AgDashboardService.cs:929 and :1230 (12 each). DistrictDirectoryController.cs:478-486 runs a board query per club with SELECT m.*. A scan found 130 loops with a SELECT inside across 64 files (AgDashboardService 10, MembershipDuesService 10, ClubAdminDashboardService 9, DistrictAdminDashboardService 8); the scan is a heuristic and includes loops over year tables.
- Fix: Replace each loop with one grouped query (GROUP BY club, GROUP BY month). Start with the 4 dashboard services.

#### PERF-008: GET /api/Members counts and scans the whole member table with 4 leading-wildcard LIKEs on every page
- Area: Database. Effort: M. Starts to hurt at: 50,000 members.
- Where: `row/api/Services/MemberService.cs:250`
- Evidence: GetAllAsync (:233-262) runs SELECT COUNT(*) FROM member_master_profile with LIKE CONCAT('%', @Search, '%') on MemberName, EmailId, PrimaryMobileNumber and RotaryId (:254-258) plus two correlated EXISTS over club_members per row (:240-247), then the page query. MembersController.cs:98-104 takes pageSize with no cap and does not clamp page. At 1,000,000 rows this is a full scan twice per request.
- Fix: Cap pageSize at 100; scope the list to the caller's clubs or district; use a FULLTEXT index or prefix search; return the count only on page 1 or cache it.

#### PERF-009: Client-controlled pageSize with no upper limit on most list endpoints
- Area: Database. Effort: S. Starts to hurt at: Now (one bad client); 10,000 users in normal use.
- Where: `row/api/Controllers/DistrictModulesController.cs:1341`
- Evidence: 67 controller actions take pageSize / limit; 50 have no cap in the controller (scan; some may be capped inside their service). Checked by hand: DistrictModulesController.cs:1341-1346 and :1375-1377 pass pageSize straight to LIMIT; ClubService.cs:409-410 only applies Math.Max(pageSize, 1); MembersController.cs:100. One request with pageSize=1000000 returns a whole table and holds a connection while it serialises. I18nController.cs:76 shows the right form: Math.Clamp(pageSize, 1, 100).
- Fix: One global action filter that clamps page >= 1 and pageSize / limit / take to 100 (200 for exports), instead of 50 separate edits.

#### PERF-010: Mass email is sent by a fire-and-forget task in the web process, one HTTP call per recipient
- Area: Heavy work. Effort: M. Starts to hurt at: Any recycle during a send today; district mails of 5,000+ recipients.
- Where: `row/api/Services/ClubMassEmailService.cs:382`
- Evidence: SendAsync starts _ = Task.Run (:382) that loops the recipients one at a time (:394-423), calls Brevo once per recipient and holds one DB connection for the whole send (:388). BackgroundWork.cs:5-7 states the limit: "in-process only, so work in flight is lost on an app restart". 31 Task.Run sites and 25 BackgroundWork.Run calls share this. An app pool recycle or deploy mid-send leaves the email half sent with no resume.
- Fix: Write the send as rows in a queue table and let the worker claim and send in batches (Brevo batch endpoint), with resume by recipient status.

#### PERF-011: Lockouts, rate limits, caches and chat live in process memory
- Area: State. Effort: M. Starts to hurt at: The day a second API instance starts.
- Where: `row/api/Services/LoginLockout.cs:21`
- Evidence: LoginLockout.cs:21 (its own comment at :11-12 says to move it for more than one instance); all rate limiters are in-memory fixed windows (Program.cs:42-90); TrialLock.cs:41; SubscriptionGateMiddleware.cs:260; FeatureGate.cs:177-178; LocalizationService.cs:48 and ServerStrings.cs:33-35 (translation memory); WebsiteReachability.cs:21; AssistantOrchestrator.cs:18 (active streams); DistrictRotaryRefreshJobRunner is a singleton job state (Program.cs:331); SignalR has no backplane (Program.cs:351, ChatService.cs:96), so a chat message reaches only users connected to the same instance.
- Fix: Redis for lockout, rate limits, the short caches and the SignalR backplane. Until then a single instance is the only correct setup.

#### PERF-012: Uploads, served media and encryption keys are on the local disk of the web server
- Area: State. Effort: L. Starts to hurt at: The day a second API instance starts; disk size at about 100,000 users.
- Where: `row/api/Program.cs:1070`
- Evidence: Media is served from wwwroot by UseStaticFiles (Program.cs:1070-1088); 72 code references use WebRootPath / wwwroot and 101 call sites write files. The Data Protection key ring that decrypts club Rotary.org credentials is in App_Data/dp-keys (Program.cs:609-611). A second instance would not see the first one's files or keys.
- Fix: Object storage (S3-compatible) behind the CDN for uploads; key ring in shared storage or a vault. Migrate with a one-time copy and keep URL paths.

#### PERF-013: Reference lookups called from 100 to 200 pages hit the database every time
- Area: Caching. Effort: S. Starts to hurt at: 250 concurrent users.
- Where: `row/api/Controllers/RotaryYearsController.cs:27`
- Evidence: GET /api/rotary-years (202 pages; RotaryYearsController.cs:26-31 to RotaryYearService.cs:19-25, a stored procedure call), GET /api/modules/coming-soon (111 pages; ModuleService.cs:699-712), GET /api/menu-switches (110 pages; MenuSwitchesController.cs:52-59), GET /api/dashboard/resolve-landing (110 pages; DashboardResolverController.cs:140-175). IMemoryCache is used in only 7 files. Only 23 [ResponseCache] attributes exist over 1,842 endpoints, and ResponseCaching does not cache requests that carry an Authorization header, so signed-in traffic gets nothing from it. The district public site endpoints have no cache and no rate limit (DistrictWebsitePublicDataController.cs:272, :385, :488).
- Fix: IMemoryCache for 5 minutes on rotary years, modules and menu switches with invalidation on write; Cache-Control: private, max-age=60 on them; output cache of 60 to 300 seconds on the anonymous public-site endpoints.

#### PERF-014: No client data cache: every page refetches the same shell data
- Area: Frontend. Effort: M. Starts to hurt at: 250 concurrent users.
- Where: `row/admin/src/services/api.ts:94`
- Evidence: No file uses TanStack Query or SWR (0 matches); there are 2,035 useEffect calls and 544 of 595 pages are client components. api.ts:94-123 creates plain axios instances with no cache or request dedupe. resolveDashboardLanding is called from 3 shell components (HeaderAdminDashboardLink.tsx:49, DashboardSwitcher.tsx:177, BackToAdminDashboard.tsx:65). getRotaryYears is called directly from DashboardYearFooterText.tsx:26, DistrictAdminHeaderSubtitle.tsx:28, DistrictAdminYearSelector.tsx:47 and useCurrentRotaryYear.ts:28, bypassing the dedupe in useRotaryYears.ts:29.
- Fix: Add TanStack Query at the api layer for the 10 shell lookups first (staleTime 5 minutes), then move pages over module by module. No big-bang rewrite.

#### PERF-015: No rate limit on 1,765 of 1,842 endpoints
- Area: Security at scale. Effort: S. Starts to hurt at: 1,000 users; immediately when a CDN or load balancer is added.
- Where: `row/api/Program.cs:42`
- Evidence: Program.cs:42-90 defines only named per-IP policies (auth, translate, feed, public-read and others). The inventory shows rateLimit = none on 1,765 endpoints, including every signed-in endpoint and the district public site. One script or one broken client can take all of the single server's capacity. The limiters key on RemoteIpAddress, so behind a CDN or load balancer every user shares one bucket unless ForwardedHeaders:KnownNetworks is set (Program.cs:36-40); the auth policy of 10 sign-ins a minute per IP (:44-47) would then lock everyone out.
- Fix: Add a global limiter partitioned by memberId (for example 600 a minute) and by IP for anonymous calls; set KnownNetworks with the CDN / load balancer ranges before go-live behind one; move the counters to Redis in Phase 2.

#### PERF-016: Missing indexes on tenant and year columns
- Area: Database. Effort: S. Starts to hurt at: 10,000 users (tables are small today: 182 MB in total).
- Where: `row/database/schema.sql:281`
- Evidence: schema.sql shows only single-column or primary-key indexes on tables the dashboards filter by club and year: club_attendance (:281, KEY fk_club_id only) used at DistrictAdminDashboardService.cs:850-851 and :866-867; trf_contributions (:4666, three separate single-column keys) used at ClubAdminDashboardService.cs:234, :251, :259; district_citation_club_entry (:1568, primary key only) used at ClubAdminDashboardService.cs:295 and :307; membership_dues (:3596), club_credits (:437), club_mass_emails (:769), district_committee_member (:1749), club_dues_payments (:590) and membership_dues_payments (:3689) have a primary key only. Year project tables are created with idx_club_module and idx_year but nothing on fk_district_id (YearTableResolver.cs:210-214). Full list with SQL in proposedIndexes.
- Fix: Apply the proposed indexes after checking SHOW INDEX on the live database: schema.sql is behind the live schema (club_mass_email_recipients has idx_cmer_mass_email only in DatabaseInitializer.cs:4770).

### Medium

#### PERF-017: Pool size is not set; every pooled open costs extra round trips
- Area: Connections. Effort: S. Starts to hurt at: 250 concurrent users; a second instance.
- Where: `row/api/Services/RowDb.cs:19`
- Evidence: RowDb.Build (:19-28) adds no pool settings and the repo connection strings are empty (appsettings.Production.json:9-11), so the pool is the MySqlConnector default of 100 per process unless the server web.config says otherwise (not readable from the repo). MySQL max_connections is 300 and is shared with 6 workers and other sites: two API instances would already claim 200. The opened callback runs SET time_zone on every open (:22-27) on top of the driver resetting the connection on reuse, so each of the 3 to 6 opens in one request adds round trips before the first real query.
- Fix: Set MaximumPoolSize (for example 60) and ConnectionIdleTimeout in the connection string and record the option names in the deploy README; run SET time_zone only when the callback reports a new or reset connection and test ConnectionReset=false (GET_LOCK is released explicitly at EventsLinkService.cs:300-303).

#### PERF-018: 277 LIKE patterns, most with a leading wildcard; global search adds correlated counts per row
- Area: Database. Effort: M. Starts to hurt at: 100,000 members.
- Where: `row/api/Services/ClubService.cs:462`
- Evidence: ClubService.GetMembersAsync count query (:457-484) has 7 LIKE filters including an EXISTS over member_family_details; it is scoped by fk_club_id so it is cheap today. GlobalSearchController.cs:39-110 matches zones, districts and clubs with LIKE and 3 to 5 correlated COUNT subqueries per result row. 277 LIKE occurrences in Controllers and Services.
- Fix: Keep club-scoped LIKE; for global and district-wide search add FULLTEXT indexes or a search service in Phase 3.

#### PERF-019: No response compression in the API
- Area: Payloads. Effort: S. Starts to hurt at: 1,000 users (bandwidth and tail latency on mobile).
- Where: `row/api/Program.cs:232`
- Evidence: Program.cs has AddResponseCaching (:232) and UseResponseCaching (:971) but no AddResponseCompression / UseResponseCompression, and row/api/web.config (1-37) has no urlCompression or httpCompression element. JSON lists go out uncompressed unless IIS dynamic compression is switched on at server level (not visible in the repo).
- Fix: Enable IIS dynamic compression for application/json in web.config, or AddResponseCompression with Brotli and EnableForHttps. Confirm with a response header check.

#### PERF-020: Uploaded media is served with no Cache-Control and no CDN
- Area: Payloads. Effort: S. Starts to hurt at: 1,000 users.
- Where: `row/api/Program.cs:1072`
- Evidence: OnPrepareResponse (:1072-1087) sets CORS and an SVG policy only. Photos, PDFs and logos are revalidated on every view and always served by the API process.
- Fix: Cache-Control: public, max-age=86400 on /uploads and /Documents (longer once file names are content-hashed) and a CDN in front.

#### PERF-021: Large client bundle: 836 chunks, 26.9 MB of JS, one 9,477-line API module
- Area: Frontend. Effort: M. Starts to hurt at: 1,000 users on mobile networks.
- Where: `row/admin/src/services/api.ts:1`
- Evidence: deploy/admin/.next/static/chunks holds 836 JS files, 26.9 MB in total; the largest are 842 KB, 474 KB and 408 KB (uncompressed). services/api.ts is 9,477 lines with 1,477 exported functions and module-level side effects (axios instances and interceptors at :94-190), imported by nearly every page. next/dynamic is used in 25 files; 150 raw <img> tags against 65 files using next/image. Heavy libraries in package.json: recharts, quill, jspdf, html2canvas, leaflet, gsap, framer-motion.
- Fix: Load recharts, quill, jspdf, html2canvas and leaflet with next/dynamic where they are not on first paint; split api.ts by domain as pages are touched; check the 842 KB chunk with the bundle analyser.

#### PERF-022: Admin Next.js is one node process behind IIS and also serves its own static files
- Area: Hosting. Effort: S. Starts to hurt at: 1,000 concurrent users.
- Where: `row/admin/web.config:14`
- Evidence: httpPlatform starts a single node server.js (:14-17) and the handler maps path="*" (:11), so /_next/static assets go through node as well. One node process uses one CPU core for rendering.
- Fix: Serve /_next/static from the CDN (immutable, 1 year); in Phase 2 run 2 or more admin instances behind the load balancer.

#### PERF-023: Login does about 10 sequential queries plus a blocking BCrypt check
- Area: Auth. Effort: S. Starts to hurt at: 10,000 users (morning sign-in peak).
- Where: `row/api/Services/AuthService.cs:82`
- Evidence: LoginAsync (:33-170) runs member, credential, roles, hierarchy, last login, trial lock, update, MFA gate, audit insert and scopes queries in sequence (:51-167) and calls BCrypt.Net.BCrypt.Verify synchronously at :82 (and DummyVerify on failures, LoginLockout.cs:47). BCrypt is CPU-bound by design, so sign-in bursts are limited by cores, not by the database.
- Fix: Keep the work factor; size CPU for the sign-in peak in Phase 2 and let the load balancer spread it; merge the read queries into one QueryMultiple.

#### PERF-024: Uploads are buffered fully in memory and photos are re-encoded on the request thread
- Area: Heavy work. Effort: S. Starts to hurt at: 1,000 users.
- Where: `row/api/Program.cs:150`
- Evidence: FormOptions.MemoryBufferThreshold = int.MaxValue (:150) with a 55 MB body limit (:137) keeps each upload in RAM; PhotoUploadOptimizeFilter runs on every request with a file (:99-100) and re-saves photos at 2560 px before the action. Twenty parallel 50 MB uploads need about 1 GB in the same process that also hosts 35 jobs.
- Fix: Remove the MemoryBufferThreshold override (default spools to disk after 64 KB); in Phase 2 upload straight to object storage and resize in a worker.

#### PERF-025: Exports, Office-to-PDF conversion and Rotary.org sync run on the request path
- Area: Heavy work. Effort: M. Starts to hurt at: 1,000 users.
- Where: `row/api/Services/OfficeToPdfConverter.cs:22`
- Evidence: OfficeToPdfConverter serialises LibreOffice runs with a static SemaphoreSlim(1,1) (:22), so conversions queue behind each other inside requests. new XLWorkbook appears in 5 controllers and 16 services, and the inventory lists 77 export endpoints, all synchronous. Manual Rotary.org cache refresh is a single request with a 300 second client timeout (api.ts:6391 and :6427 to RotaryOrgManualSyncController.cs:175 and :871).
- Fix: Keep small exports inline; send exports over about 5,000 rows, PDF conversion and Rotary.org refresh to the Phase 2 queue with a status endpoint (the pattern already used at api.ts:1284-1293).

#### PERF-026: Every cold start runs the schema initializer and 6 more Ensure steps before serving
- Area: Hosting. Effort: M. Starts to hurt at: Now (each recycle); worse with autoscaling.
- Where: `row/api/Program.cs:664`
- Evidence: Unless Database:SkipInit is set (:664), startup runs DatabaseInitializer (the comment above it says about 900 DDL statements), then EnsureGoalSettingSchemaAndSeedAsync (:700) and five more Ensure* calls after it. In IIS in-process hosting this runs after every idle shutdown, recycle and deploy, and the first user waits. MenuSwitchesController.cs:38-48 also creates its table on first use.
- Fix: Run migrations as a deploy step, set Database:SkipInit=true on web instances, and keep the app pool always running.

#### PERF-027: Translation provider is called inside requests; Events HTTP clients have no client timeout
- Area: Resilience. Effort: S. Starts to hurt at: 10,000 users.
- Where: `row/api/Services/Localization/LocalizationService.cs:251`
- Evidence: TranslateAsync (:109-165) calls the external provider on a cache miss (:251) with an 8 second timeout (:26), inside the request, with a per-process memory (:48). Program.cs:422-431 sets Timeout.InfiniteTimeSpan on four Events clients and relies on per-request timeouts.
- Fix: Return the source text on a miss and translate in the background (StringTranslationBackgroundService already exists); add a circuit breaker on the provider and a finite default timeout on the Events clients.

### Low

#### PERF-028: Health check opens a database connection on every call
- Area: Hosting. Effort: S. Starts to hurt at: Phase 2 (load balancer probes).
- Where: `row/api/Controllers/PublicBrandController.cs:43`
- Evidence: HealthController.Get (:43-55) opens a pooled connection and runs SELECT 1 (plus the SET time_zone round trip) each time. A load balancer probing 2 instances every 5 seconds is fine, but it cannot tell "process alive" from "database slow".
- Fix: Add /api/health/live with no I/O for liveness and keep the database check for readiness, cached for 5 seconds.

#### PERF-029: SELECT * and m.* on wide tables
- Area: Database. Effort: S. Starts to hurt at: 10,000 users.
- Where: `row/api/Controllers/DistrictDirectoryController.cs:486`
- Evidence: 30 SELECT * / alias.* occurrences. DistrictDirectoryController.cs selects m.* from member_master_profile (50 columns) inside the per-club loop (:478-490); its own comment at :34 notes that m.* carries device and sign-in fields that must be stripped afterwards.
- Fix: Name the columns in the directory and list queries.

#### PERF-030: stdout logging is on in the production web.config templates
- Area: Hosting. Effort: S. Starts to hurt at: Disk fills over months.
- Where: `row/api/web.config:8`
- Evidence: stdoutLogEnabled="true" in row/api/web.config:8 and row/admin/web.config:17. These files grow without rotation on the same disk as the database and uploads.
- Fix: Turn stdout logging off outside troubleshooting and ship structured logs (Phase 3 observability).

#### PERF-031: Polling timers of 4 to 5 seconds on a few screens
- Area: Frontend. Effort: S. Starts to hurt at: 10,000 users.
- Where: `row/admin/src/components/goal-rotary/RotaryOrgSync.tsx:91`
- Evidence: setInterval(load, 5000) at RotaryOrgSync.tsx:91, events gate page.tsx:86 (5 s), badges page.tsx:303 (4 s), cct page.tsx:47 (10 s, paused when hidden), and four 60 second goal checks (DishaGoalsScreen.tsx:47, rcc-goals/page.tsx:99, DishaMessages.tsx:76, GoalOversightMatrix.tsx:93). Only the cct page checks document.hidden.
- Fix: Pause polling when the tab is hidden and stop when the job is done; use the existing SignalR hub for job status later.

## Background jobs with 2 or more instances

All 35 hosted services are registered in `row/api/Program.cs:373-581`. Two were read for claim logic; the others are classed by what they do and must be checked before a second instance runs them. The simplest safe setup is to run them in one worker process only (`BackgroundJobs:Enabled=false` on web instances, `Program.cs:474`).

| Job | Status with 2+ instances | Needs |
|---|---|---|
| EmailScheduledSendBackgroundService | Unsafe (read): no claim before send, marks after (`:90-115`, `:576`). Duplicate emails and double credit reservation. | Atomic claim, then queue |
| AnnouncementPushBackgroundService | Safe (read): claims with a guarded UPDATE (`:83-87`). | Nothing; move to the worker anyway |
| EventPush, DocumentPush, NewsletterPush, ProjectPush, ReminderPush | Expected safe (same family and 60 s loop as AnnouncementPush). Not read. | Confirm the guarded UPDATE in each |
| ClubLeadershipEmail, GrantNotificationEmail, ClubWebsiteReminder, MeetingReminder, VolunteerReminder, VolunteerFollowup, YouthReminder, ProspectFollowUp, InvitePrompt, TargetAlerts, Engagement, TenantRenewal, SubscriptionDaily, DailyStatsReport, DistrictPerformanceReport, CustomReportSchedule | Treat as unsafe: each sends email or reminders on a timer; a second instance repeats the send unless a log row is claimed first. Not read. | Leader lock (MySQL GET_LOCK per job, already used at `EventsLinkService.cs:300`) or the queue |
| CreditExpiry, MembershipDuesReconciliation, RazorpaySettlementSync, RotaryYearRollover, PlanningCutover, CitationAutoPoints, PrivacyRetention, EventsRoleSync, ClubCacheRefresh, WebsiteProvisioning | Treat as unsafe: they change money, year state or provisioning. Running twice at once risks double updates. Not read. | Leader lock; run on one worker |
| PushLogCleanup, StringTranslation | Low risk: deletes old rows / fills translations (INSERT IGNORE at `LocalizationService.cs:222`). Wasteful, not harmful. | Leader lock for tidiness |
| 6 worker programs (AssistantIndex, AwardsAutoCalc, Greetings, RccGoalsFetcher, RotaryOrgReportsFetcher, RotaryOrgSync) | Already separate processes. Not reviewed. | Keep on one worker host; check overlap protection |

## Hottest endpoints

Ranked by how many admin pages reference them (from `qa/inventory.json`), plus login, member lists, dashboards and health.

| Endpoint | Pages | Where | Note |
|---|---|---|---|
| `GET /api/rotary-years` | 202 | `row/api/Controllers/RotaryYearsController.cs:27` | No cache; stored procedure per call (RotaryYearService.cs:19-25). PERF-013. |
| `GET /api/Clubs/{id}` | 188 | `row/api/Controllers/ClubsController.cs:69` | Scope check runs first (PERF-004), then ClubService.GetByIdAsync (ClubService.cs:144). |
| `GET /api/modules/coming-soon` | 111 | `row/api/Controllers/ModulesController.cs:137` | No cache (ModuleService.cs:699-712). PERF-013. |
| `GET /api/dashboard/resolve-landing` | 110 | `row/api/Controllers/DashboardResolverController.cs:78` | Called from 3 shell components per page (PERF-014); several role queries (DashboardResolverController.cs:140-175). |
| `GET /api/menu-switches` | 110 | `row/api/Controllers/MenuSwitchesController.cs:53` | No cache; EnsureTable on first use (MenuSwitchesController.cs:52-59). PERF-013. |
| `PUT /api/members/me/language` | 107 | `row/api/Privacy/PrivacyController.cs:142` | Referenced by the language picker on every page but only sent when the user changes language (LanguagePicker.tsx:26). Not a load concern. |
| `GET /api/district-admin/districts/{districtId}/all-clubs` | 106 | `row/api/Controllers/DistrictModulesController.cs:1307` | Two queries, indexed (DistrictModulesController.cs:1307-1329). Cacheable for 5 minutes. |
| `GET /api/club-admin-dashboard/available-years` | 102 | `row/api/Controllers/ClubAdminDashboardController.cs:57` | 8 DISTINCT scans plus a query per year table (PERF-006). |
| `GET /api/Districts/{id}` | 85 | `row/api/Controllers/DistrictsController.cs:61` | Scope check (PERF-004) then detail. Service not read. |
| `GET /api/recipient-info/club/{clubId}` | 46 | `row/api/Controllers/RecipientInfoController.cs:32` | Not reviewed in detail. |
| `GET /api/recipient-info/district/{districtId}` | 46 | `row/api/Controllers/RecipientInfoController.cs:51` | Not reviewed in detail. |
| `GET /api/modules` | 41 | `row/api/Controllers/ModulesController.cs:86` | Not reviewed in detail. |
| `GET /api/clubs/{clubId}/projects/{yearId}/{id}` | 29 | `row/api/Controllers/ProjectsController.cs:48` | Not reviewed in detail. |
| `GET /api/Districts` | 26 | `row/api/Controllers/DistrictsController.cs:44` | Not reviewed in detail. |
| `GET /api/area-of-focus` | 24 | `row/api/Controllers/AreaOfFocusController.cs:32` | Not reviewed in detail. |
| `GET /api/funding` | 23 | `row/api/Controllers/FundingController.cs:22` | Not reviewed in detail. |
| `GET /api/credit-management/district/{districtId}/balance` | 22 | `row/api/Controllers/CreditManagementController.cs:180` | Read by the district topbar on every district page; club_credits has a primary key only (PERF-016). |
| `GET /api/goal-setting-rotary/rotary-org-values` | 17 | `row/api/Controllers/GoalSettingRotaryController.cs:82` | Not reviewed in detail. |
| `POST /api/members/{memberId:int}/foundation-designations` | 16 | `row/api/Controllers/FoundationDesignationsController.cs:111` | Not reviewed in detail. |
| `GET /api/members/{memberId:int}/foundation-designations` | 16 | `row/api/Controllers/FoundationDesignationsController.cs:95` | Not reviewed in detail. |
| `POST /api/Auth/login` | 1 | `row/api/Controllers/AuthController.cs:22` | About 10 sequential queries plus BCrypt (PERF-023); in-memory lockout (PERF-011). |
| `GET /api/Members` | 3 | `row/api/Controllers/MembersController.cs:98` | Full-table count with leading-wildcard LIKE (PERF-008). |
| `GET /api/club-admin-dashboard/overview` | 14 | `row/api/Controllers/ClubAdminDashboardController.cs:69` | About 20 sequential queries with loops (PERF-002, PERF-007). Prefetched with the other 7 club dashboard endpoints. |
| `GET /api/club-admin-dashboard/membership` | 14 | `row/api/Controllers/ClubAdminDashboardController.cs:93` | Month loop of 9 queries (ClubAdminDashboardService.cs:561-566). Prefetched on every club admin load (PERF-002). |
| `GET /api/Clubs/{id}/members` | 14 | `row/api/Controllers/ClubsController.cs:78` | Holds a connection while opening another (PERF-005); count query with 7 LIKEs (PERF-018); pageSize uncapped (PERF-009). |
| `GET /api/district-admin-dashboard/egovernance` | 14 | `row/api/Controllers/DistrictAdminDashboardController.cs:72` | One attendance query per club (PERF-007). |
| `GET /api/health` | 0 | `row/api/Controllers/PublicBrandController.cs:43` | Database round trip per probe (PERF-028). |

## Pages by API calls (top 20)

Static count of distinct API client functions referenced by the page and its component files (qa/inventory.json pages[].apiCalls). Upper bound, not the number fired on load.

| Page | API functions referenced | of which GET | File |
|---|---|---|---|
| `/district-admin-dashboard/egovernance` | 84 | 61 | `row/admin/src/app/district-admin-dashboard/egovernance/page.tsx` |
| `/district-admin-dashboard/rcc-goals` | 65 | 38 | `row/admin/src/app/district-admin-dashboard/rcc-goals/page.tsx` |
| `/district-admin-dashboard/district-set-goals` | 56 | 33 | `row/admin/src/app/district-admin-dashboard/district-set-goals/page.tsx` |
| `/club-admin-dashboard/e-governance` | 48 | 41 | `row/admin/src/app/club-admin-dashboard/e-governance/page.tsx` |
| `/district-admin-dashboard/membership` | 48 | 26 | `row/admin/src/app/district-admin-dashboard/membership/page.tsx` |
| `/districts/[id]/citation/v2` | 43 | 25 | `row/admin/src/app/districts/[id]/citation/v2/page.tsx` |
| `/district-admin-dashboard/grants` | 40 | 24 | `row/admin/src/app/district-admin-dashboard/grants/page.tsx` |
| `/ag-dashboard/reports` | 38 | 35 | `row/admin/src/app/ag-dashboard/reports/page.tsx` |
| `/districts/[id]/district-report` | 38 | 35 | `row/admin/src/app/districts/[id]/district-report/page.tsx` |
| `/club-admin-dashboard/communication` | 35 | 22 | `row/admin/src/app/club-admin-dashboard/communication/page.tsx` |
| `/settings/club-websites` | 33 | 15 | `row/admin/src/app/settings/club-websites/page.tsx` |
| `/clubs/[id]/club-monthly-report/v3/[yearId]/[month]` | 27 | 19 | `row/admin/src/app/clubs/[id]/club-monthly-report/v3/[yearId]/[month]/page.tsx` |
| `/planning` | 27 | 11 | `row/admin/src/app/planning/page.tsx` |
| `/club-admin-dashboard/accounts` | 26 | 12 | `row/admin/src/app/club-admin-dashboard/accounts/page.tsx` |
| `/district-admin-dashboard/district-committee` | 26 | 12 | `row/admin/src/app/district-admin-dashboard/district-committee/page.tsx` |
| `/district-admin-dashboard/quick-links/mass-email/compose` | 26 | 16 | `row/admin/src/app/district-admin-dashboard/quick-links/mass-email/compose/page.tsx` |
| `/districts/[id]/district-committee/groups/[groupId]` | 26 | 10 | `row/admin/src/app/districts/[id]/district-committee/groups/[groupId]/page.tsx` |
| `/club-admin-dashboard/communication/mass-email/compose` | 25 | 15 | `row/admin/src/app/club-admin-dashboard/communication/mass-email/compose/page.tsx` |
| `/district-admin-dashboard/district-committee/groups/[groupId]` | 25 | 10 | `row/admin/src/app/district-admin-dashboard/district-committee/groups/[groupId]/page.tsx` |
| `/settings/wallet` | 25 | 15 | `row/admin/src/app/settings/wallet/page.tsx` |

Traced by hand for the club admin overview (`/club-admin-dashboard/dashboard/overview`): 6 GET functions from the root layout (`AppHeader`, `ConsentGate`, `FeatureGate`, `HelpLink`, `LoginAnnouncementPopup`, `HeaderAdminDashboardLink`), 21 reachable from the club admin layout (8 of them the dashboard prefetch at `ClubAdminDashboardCacheContext.tsx:134-145`) and 4 more on the page itself. Not all of the 31 fire for every user (some depend on role or state), which is consistent with the reported figure of about 27 calls on load. Every other club admin page pays the same layout cost on a hard load.

## Proposed indexes

Check each with `SHOW INDEX` and `EXPLAIN` on `row_prod_copy` first. All are reversible with `DROP INDEX`. Ship them as a dated migration with a `-down.sql`.

| Table | Columns | Reason |
|---|---|---|
| club_attendance | fk_club_id, fk_year_id, isdeleted | Dashboards count meetings per club and year (DistrictAdminDashboardService.cs:850, :866; ClubAdminDashboardService.cs:2001). Only KEY fk_club_id exists (schema.sql:281). |
| trf_contributions | fk_club_id, fk_year_id, isdeleted | Club overview and foundation tabs sum by club and year (ClubAdminDashboardService.cs:234, :251, :259, :432). Three single-column keys exist (schema.sql:4666). |
| district_citation_club_entry | fk_club_id, fk_year_id | Read on every club overview (ClubAdminDashboardService.cs:295, :307). Primary key only (schema.sql:1568). |
| district_citation_club_entry | fk_district_id, fk_year_id | District citation matrix reads by district and year. Primary key only (schema.sql:1568). Query not read: confirm with EXPLAIN. |
| membership_dues | fk_club_id, fk_district_id | 46-column table with a primary key only (schema.sql:3596); joined by club in GetAvailableYearsAsync (ClubAdminDashboardService.cs:2006-2010) and the dues screens. |
| membership_dues_payments | fk_member_profile_id | Primary key only (schema.sql:3689). Query not read: confirm with EXPLAIN. |
| club_dues_payments | fk_club_id | 42-column table with a primary key only (schema.sql:590). Query not read: confirm with EXPLAIN. |
| club_credits | fk_district_id, fk_club_id | Primary key only (schema.sql:437); the district credit balance is read by the district topbar on every district admin page (CreditManagementController.cs:180-185). Service query not read: confirm with EXPLAIN. |
| club_mass_emails | fk_club_id, fk_district_id, isdeleted | Primary key only (schema.sql:769); listed per club or district (ClubMassEmailsController.cs:39). |
| district_committee_member | fk_district_id, fk_year_id | Primary key only (schema.sql:1749); the committee screens read by district and year. Query not read: confirm with EXPLAIN. |
| district_committee_member | fk_member_id | Same table: lookups of one member's committee roles. Confirm with EXPLAIN. |
| district_ag | fk_member_id, is_active, isdeleted | AG scope is checked per request (ScopeWriteGuardMiddleware.cs:203-206); the only secondary key leads with fk_club_id (schema.sql:1464), so "which clubs does this AG hold" scans the table. |
| announcements | PushNotificationSent, PublishDateTime | Polled every 60 seconds by the push job (AnnouncementPushBackgroundService.cs:52-59). The predicate IFNULL(PushNotificationSent, 0) = 0 must also be rewritten (or the column made NOT NULL DEFAULT 0), or the index is not used. |
| announcements | fk_district_id, isdeleted | District announcement lists (DistrictModulesController.cs:261); only fk_club_id is indexed (schema.sql:67). |
| rotary_projects_<year> (each year table, and the CREATE template in YearTableResolver.cs:154-215) | fk_district_id, isdeleted, project_date | District project lists and district dashboards filter by district (DistrictModulesController.cs:1341-1377); the year tables index club and year only (YearTableResolver.cs:210-214). |
| member_master_profile | MemberName, EmailId, PrimaryMobileNumber, RotaryId (FULLTEXT) | Global member search uses four leading-wildcard LIKEs (MemberService.cs:254-258). Needs the query changed to MATCH ... AGAINST; only worth it if the endpoint stays global. |

```sql
CREATE INDEX idx_club_attendance_club_year ON club_attendance (fk_club_id, fk_year_id, isdeleted);
CREATE INDEX idx_trf_club_year ON trf_contributions (fk_club_id, fk_year_id, isdeleted);
CREATE INDEX idx_citation_entry_club_year ON district_citation_club_entry (fk_club_id, fk_year_id);
CREATE INDEX idx_citation_entry_district_year ON district_citation_club_entry (fk_district_id, fk_year_id);
CREATE INDEX idx_membership_dues_club ON membership_dues (fk_club_id, fk_district_id);
CREATE INDEX idx_md_payments_member ON membership_dues_payments (fk_member_profile_id);
CREATE INDEX idx_club_dues_payments_club ON club_dues_payments (fk_club_id);
CREATE INDEX idx_club_credits_owner ON club_credits (fk_district_id, fk_club_id);
CREATE INDEX idx_mass_emails_owner ON club_mass_emails (fk_club_id, fk_district_id, isdeleted);
CREATE INDEX idx_dc_member_district_year ON district_committee_member (fk_district_id, fk_year_id);
CREATE INDEX idx_dc_member_member ON district_committee_member (fk_member_id);
CREATE INDEX idx_district_ag_member ON district_ag (fk_member_id, is_active, isdeleted);
CREATE INDEX idx_ann_push_pending ON announcements (PushNotificationSent, PublishDateTime);
CREATE INDEX idx_ann_district ON announcements (fk_district_id, isdeleted);
CREATE INDEX idx_district_date ON rotary_projects_2026_27 (fk_district_id, isdeleted, project_date);  -- repeat per year table and add to the CREATE TABLE template
CREATE FULLTEXT INDEX ft_member_search ON member_master_profile (MemberName, EmailId, PrimaryMobileNumber, RotaryId);
```

## Not covered

- Live server settings: IIS app pool (idle timeout, recycling, queue length, always running), IIS dynamic compression, the real connection string options and MySQL my.ini are not in the repo. Read-only review; nothing was requested from the live site or database.
- No EXPLAIN was run. Index proposals come from schema.sql and the queries read; schema.sql is behind the live schema in at least one place, so each index needs SHOW INDEX and EXPLAIN on row_prod_copy first. Six proposals are marked "query not read".
- The 220 stored procedures in schema.sql (116 call sites) were not opened.
- Of the 35 hosted services only EmailScheduledSendBackgroundService and AnnouncementPushBackgroundService were read for claim logic; the rest are classed by pattern in the job table.
- The 6 worker programs under row/workers (how they are scheduled, overlap protection) were not read.
- The mobile app, the club and district public websites and their own caching were not reviewed; only the API endpoints they call.
- Runtime API calls per page were not measured in a browser. pagesByApiCalls counts API functions referenced by a page and its components (static), so it is an upper bound; the club admin figure was traced by hand in the layout and overview page.
- Payload sizes were not measured (no requests sent). The load test should record response bytes for the list and dashboard endpoints.
- Only the overview and available-years methods of the club dashboard service and the e-governance method of the district service were read line by line; the others were scanned for loops.
- Payment, webhook and Stripe paths were not reviewed for throughput.
- The N+1 count (130 loops) and the pageSize count (50 uncapped) come from text scans, not from reading each site.
