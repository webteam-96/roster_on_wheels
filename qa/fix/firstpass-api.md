# First pass + security + scale: API fixes, Medium and Low (running table)

Fixer "firstpass", 11 Dec. Build folder `C:/rowfix/firstpass`, local API on 127.0.0.1:5084 against `row_prod_copy`.
Nothing committed, nothing deployed, nothing run against the live database or the test site.
Items already in `round1-api.md` are not repeated here except where this list names them.

## Fixed

| Bug / finding | Status | Files changed | Test added | Local proof (before -> after) |
|---|---|---|---|---|
| BUG-028 / API-SELF-001 (settings saved with missing flags switch the others off) | fixed: a flag that is not sent stays as it was | Controllers/MobileMemberSettingsController.cs, DTOs/MobileMemberSettingsDtos.cs | FirstPassApiFixTests | PUT privacy with one flag: 200, the other 7 flags unchanged (was: all set to off). PUT notifications `{}`: 200, nothing changed. One flag flipped: only that flag changed. Restored |
| BUG-029 / SEC-MASS-001 / SEC-S-006 (self edit changes Rotary ID, donor level) | fixed: on any self edit that is not a Super Admin's, Rotary ID, donor recognition, youth flag and joining date keep their stored values (web and app) | Controllers/MembersController.cs | FirstPassApiFixTests | Club Admin PUT own card with donorRecognition QA-TEST and a new rotaryId: 204, next GET shows the old values (was: both saved) |
| BUG-139 / SEC-INFO-001 / SEC-S-008 (duplicate check names the holder) | fixed: name and club are told only to Super Admin or whoever manages the holder's club; anyone else gets "This email is already in use." | Controllers/MembersController.cs | FirstPassApiFixTests | Plain member PUT own card with another member's email: 409 "This email is already in use. Please use a different email." (was: name and club). Club Admin of the holder's club: 409 still names the holder |
| BUG-141 / AUTHZ-1643 (Rotary.org ping answers 500) | fixed: 502 with a plain message | Controllers/RotaryOrgSyncController.cs | FirstPassApiFixTests | GET /api/admin/rotary-org-sync/ping as Super Admin: 500 -> 502 "Rotary.org did not answer, or its sign-in is not set up on this server." |
| SEC-S-011 (runtime exception text shown to clients) | fixed: only an exception thrown by the API's own code keeps its message (400 / 404 / 403); the same exception types thrown inside the runtime, Dapper or the MySQL driver take the generic 500 answer and are logged. Development still shows detail | Program.cs, Services/SafeErrors.cs | FirstPassApiFixTests (runtime throw refused, a service's business rule accepted) | not replayed: the local run is Development, which shows detail by design. Covered by the test |
| SEC-S-013 (old reset links stay usable) | fixed in part: a successful reset or password change closes every other open reset link of that member. The 8 hour lifetime is unchanged (owner decision) | Services/AuthService.cs | FirstPassApiFixTests | not replayed (no email on the local copy) |
| SEC-S-010 / PERF-024 (uploads held whole in memory) | fixed: the MemoryBufferThreshold override is gone, so uploads over 64 KB go to a temp file (framework default) | Program.cs | FirstPassApiFixTests | not replayed; see Unsure |
| SEC-S-017 (CORS accepts http origins of own hosts) | fixed: https only; http only for a browser on the same machine | Program.cs | FirstPassApiFixTests | not replayed (the rule runs outside Development only) |
| change-password had no guess limit (rate limits on sensitive endpoints) | fixed: same limit as sign-in (10 a minute per IP) | Controllers/AuthController.cs | FirstPassApiFixTests | not replayed (no call loops) |
| PERF-005 (one request holds a connection while opening a second) | fixed in the two places named: the scope read check and the club member list | Services/ScopeWriteGuardMiddleware.cs, Services/ClubService.cs | FirstPassApiFixTests, ScopeGuardTests (existing) still pass | member reads own club members 200, another club 403, district member list 403 (unchanged) |
| PERF-007 (one query per club: district e-governance attendance) | fixed: one query for all clubs of the district | Services/DistrictAdminDashboardService.cs | FirstPassApiFixTests | GET /api/district-admin-dashboard/egovernance?districtId=1: 200; attendance per club equals the old per-club query (7.4 and 28.6, 0 differences) |
| PERF-007 (one query per month: member growth on club overview, club membership, district membership) | fixed: nine queries -> one, in three endpoints | Services/ClubAdminDashboardService.cs, Services/DistrictAdminDashboardService.cs | FirstPassApiFixTests | club 31753 and club 1 overview + membership, district 1 membership: 200, month figures equal the old per-month queries |
| PERF-028 (health check always opens a database connection) | fixed: GET /api/health/live answers without the database; GET /api/health unchanged | Controllers/PublicBrandController.cs | none (one line, no logic) | GET /api/health/live 200 {"status":"ok"} |
| PERF-016 (missing indexes) | script pair written, tried on the local copy only (up, EXPLAIN uses the new index, down). NOT run anywhere else | row/database/maintenance/2026-12-11-scale-indexes.sql, 2026-12-11-scale-indexes-down.sql | - | local: 13 indexes created and dropped again; the local copy is as it was |
| SEC-S-016 (worker driver advisory) | fixed: MySqlConnector 2.5.0 -> 2.6.2 in AssistantIndexWorker (the version the API already uses); worker builds | row/workers/AssistantIndexWorker/AssistantIndexWorker.csproj | - | build 0 errors |

## Already fixed in the working copy (checked, no change)

| Bug / finding | Where | Local proof |
|---|---|---|
| BUG-090 / AUTHZ-1663, 1664 (subscription state of another club / district) | SubscriptionsController (ViewerScope) | member: other club 403, own club 200 |
| BUG-091 / AUTHZ-1697 (tenant state of another district) | TenantsController (ViewerScope) | member: district 484: 403 |
| SEC-IDOR-005 (member reads another club's member list) | scope guard + ViewerScope | member: /api/clubs/1/members 403, own club 200; /api/Members lists 7 (own club only) |
| BUG-004, 005, 010, 011, 012, 009, 162; SEC-S-001, 002, 003, 005; PERF-008, PERF-009 | round 1 (see round1-api.md) | - |
| Sign-in lockout, no account-existence hint on sign-in / forgot password, hashed reset tokens, 2 minute reset cooldown, rate limits on sign-in, forgot / reset password, MFA and magic links | in code already (static review "checked and correct") | - |

## Not fixed

| Bug / finding | Why | What it needs |
|---|---|---|
| BUG-017 (OCV document download 404) | not a code bug: the file is not on the disk (same as DEEP-DST-OCV-60) | the files on the server / media host |
| BUG-022 (/api/ag-dashboard/clubs/1 answers 404) | correct answer: club 1 is not in the caller's AG group ("Club not in your AG group for this year.") | nothing; the page could show the message (admin) |
| BUG-025 / SEC-AUTHN-003 / SEC-S-004 (sign out does not end the token) | needs a per-member token version column (schema), as round 1 said | owner decision |
| BUG-026 (job run history) | a new table, a shared job base class and a new admin screen: a feature, not a small fix | owner decision, about 1 to 2 days |
| BUG-027 / SEC-FILE-002 (documents open without sign-in) | changes who can see what; public pages and exported reports link to these paths on purpose | owner decision (signed links) |
| BUG-030 / SEC-HDR-003 / SEC-S-009 (CSP unsafe-inline, token in localStorage) | admin app, not API | admin fixer / owner (CSP nonces) |
| BUG-054, BUG-079 (refresh lands on another address) | admin routing, no API fault (all calls 200) | admin |
| BUG-138 / SEC-API-001 / SEC-S-012 (translate open to signed-out callers) | by design: the sign-in and public pages need it; visitors already get a smaller batch, a daily share and 120 calls a minute | owner decision if it should be tighter |
| BUG-112, 130, 132, 156, 159, 163, 166, 172, 175, 182, 187, 191 (pages over 8 s) | 8 to 69 calls per page on the one small test server; no single slow API answer is named. The dashboard queries cut above help the club and district pages | PERF-002 / PERF-014 (admin: fetch only what is on screen), hosting |
| BUG-087, 088, 094, 095, 096, 126, 154, 171 (NaN ids) | already fixed in the admin on 10 Dec; the API answers 400 / 404 correctly | - |
| BUG-150, 160, 169, 186, 202, 213, 216 (member / AG on club-admin pages) | API already answers 403; page guards are the admin's (fixed) | - |
| SEC-S-007 (dompurify) | admin package | admin fixer |
| SEC-S-014 (chat token in the query string) | needs a one-minute hub ticket endpoint and an app + admin change | about half a day; or switch off query-string logging for /api/chat/hub in IIS |
| SEC-S-015 (Plesk certificate check off by default) | the server may rely on the default | owner / server: set PleskSettings:AcceptSelfSignedCert=false once the Plesk certificate is trusted |
| SEC-S-018 (role checks by substring, 86 places) | Info level; no role name collides today; 86 edits across files other fixers are changing | a later pass |
| SEC-S-019, SEC-S-020 (HSTS includeSubDomains, API CSP default-src, issuer / audience, key length check) | Info level; HSTS waits for the wildcard certificate; separate audiences would sign every app user out | owner decision |
| PERF-001, 003, 010, 011, 012, 022, 025, 026 | hosting and architecture (second server, job worker, queue, object storage) | scaling-plan.md |
| PERF-002, 014, 021, 031 | admin app | admin |
| PERF-004, 006, 013 (cache the scope check, year list, reference lookups) | caching layers were ruled out for today | owner decision |
| PERF-015 (no global rate limit) | a per-member limit can cut off real pages (one page makes up to 69 calls) | owner decision on the number |
| PERF-017 (pool size), PERF-019 (compression), PERF-030 (stdout logging) | connection string / IIS / server web.config | server |
| PERF-018 (LIKE search), PERF-016 full-text index | needs the search queries rewritten | later |
| PERF-020 (no Cache-Control on uploads) | files such as logos are replaced under the same name; a long cache would show the old picture | owner decision (short cache, or hashed file names) |
| PERF-023 (sign-in query count) | sizing, not a bug | - |
| PERF-027 (Events clients without a client timeout) | each Events call already has its own timeout (Events:TimeoutSeconds); Events is another developer's area | - |

## Index scripts for the owner (not run on live)

`row/database/maintenance/2026-12-11-scale-indexes.sql` (undo: `2026-12-11-scale-indexes-down.sql`). 13 indexes:
club_attendance (club, year, deleted); trf_contributions (club, year, deleted); district_citation_club_entry (club, year) and (district, year);
membership_dues (club, district); membership_dues_payments (member); club_dues_payments (club); club_credits (district, club);
club_mass_emails (club, district, deleted); district_committee_member (district, year) and (member); district_ag (member, active, deleted);
announcements (district, deleted). Check SHOW INDEX on the live database first: schema.sql is behind it.
Left out: the announcements push index (the query must change first), the per-year project tables, the full-text member index.

## Checks

`dotnet test row/api.Tests --artifacts-path C:/rowfix/firstpass`:
Passed!  - Failed: 0, Passed: 1409, Skipped: 4, Total: 1413
`dotnet build row/workers/AssistantIndexWorker --artifacts-path C:/rowfix/firstpass-worker`: 0 Warning(s), 0 Error(s)
Local API stopped. Rows touched on the local copy: member 2211 settings (restored), member 2059 own card saved with the same values.

## Owner decisions

- Reset link lifetime (8 hours now; the review asks for 30 to 60 minutes).
- Sign-out / role-change revocation (token version column).
- Documents public by link; anonymous translation; delete-my-account confirmation.
- Running the index script on the live database.
- Global rate limit number; cache headers on uploads; Plesk certificate check; separate token audience for the app.
- Server: remove version headers, add Permissions-Policy to the server web.config, compression, pool size, stdout logging.

## Unsure

- Uploads over 64 KB now go through the server's temp folder (the .NET default). The IIS app pool user must be able to write there; it normally can. Try one photo and one PDF upload on the test site after deploy.
- SEC-S-011: a message from a third-party library that used to reach the user as a 400 now shows the generic 500 text. Business messages written in the API are unchanged (tested).
- A Club or District Admin can no longer change their own Rotary ID, donor recognition, youth flag or joining date; a Super Admin (or another admin, for the fields open to admins) does it.
- change-password shares the sign-in bucket: 10 calls a minute per IP, so an office behind one IP shares it.

## Round 2 (after the coordinator's follow-up, same day)

| Bug / finding | Status | Files changed | Test added | Local proof |
|---|---|---|---|---|
| BUG-143 / SEC-HDR-006 (Permissions-Policy) | fixed for the API: set in the security-headers middleware, same value as the web.config template | Program.cs | FirstPassApiFixTests | GET /api/health/live: header absent -> `Permissions-Policy: camera=(), microphone=(), geolocation=()` |
| BUG-142 / SEC-HDR-005 (version headers) | fixed where code can: the API no longer sends `Server: Kestrel`. Behind IIS the `Server: Microsoft-IIS`, `X-Powered-By` and `X-Powered-By-Plesk` headers are IIS / Plesk's own: server note | Program.cs | FirstPassApiFixTests | not replayed after the last edit (one option line) |
| SEC-S-019, the API half of SEC-S-009 / BUG-030 | fixed: JSON answers carry `default-src 'none'; frame-ancestors 'self'; base-uri 'none'`; pages, files and uploads keep their own policy | Program.cs, Services/SafeErrors.cs (ApiHeaders) | FirstPassApiFixTests | GET /api/health/live: CSP now starts with default-src 'none' |
| PERF-007 AG dashboard (excellence month series; club detail month series) | fixed: each source read once per request and bucketed by month (was 3+ queries per month, and per club per month) | Services/AgDashboardService.cs | FirstPassApiFixTests (month buckets) | old code and new code run one after the other on port 5084: /api/ag-dashboard/excellence (5 variants) and /clubs/{1, 31753, 31764, 31765}: answers identical, including non-zero months (58 / 14 projects, TRF 3155 / 3200) |
| PERF-007 district directory (board + members per club) | fixed: two queries for the whole district (was two per club) | Controllers/DistrictDirectoryController.cs | FirstPassApiFixTests | /api/district-directory/5656 for years 2026-27, 2025-26, 2019-20, as District Admin and Club Admin: answers identical (4 clubs, 43 members, board fallback year included) |
| PERF-007 CMR month breakdown | nothing to fix: `BuildCmrMonthBreakdownAsync` is never called (dead code). Left exactly as it was | - | - | - |
| Regression check of round 1 dashboard changes | - | - | - | same old-vs-new run: district egovernance, district membership (2 years), club overview and membership (clubs 31753 and 1): identical. 21 requests, 0 differences |
| PERF-029 (SELECT m.*) | not fixed, not small: the district directory sends every profile column of m.* to the client (minus the device columns), so naming columns changes the answer; the other 29 places need the same care one by one | - | - | - |
| BUG-140 / API-SELF-002 (delete-my-account) | no safe API half: the app already shows a confirmation dialog before the call (DeleteAccountDialog), the route is rate limited, a second ask returns the open request, and erasure needs an admin's approval. Demanding a password on the server would break the app build now in store review | - | - | app: optional typed confirmation, owner decision |
| SEC-S-007 (dompurify 3.4.18) | no API half. Admin: `dompurify` to 3.5.1 or later in row/admin/package.json | - | - | admin fixer |
| SEC-S-009 / BUG-030 (admin CSP unsafe-inline, token in localStorage) | API half done above (SEC-S-019). Admin half: CSP nonces or an httpOnly cookie | - | - | admin / owner |

Note for the admin fixer: both web.config templates send `geolocation=()`, but row/admin/src/components/MapPicker.tsx uses the browser's location. If the server's admin web.config gets that line, "use my location" stops working; the admin value should be `geolocation=(self)`.

Checks, round 2: `dotnet test row/api.Tests --artifacts-path C:/rowfix/firstpass`: Passed!  - Failed: 0, Passed: 1438, Skipped: 4, Total: 1442. Local API stopped. The reference copy of the old code is in C:/rowfix/firstpass-old (outside the repo, can be deleted).
