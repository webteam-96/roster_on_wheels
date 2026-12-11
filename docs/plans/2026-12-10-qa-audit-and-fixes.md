# PLAN: ROW full QA audit, documentation page, then fixes (10 Dec 2026)

## Task card

**Goal:** find every bug and issue in ROW (web), document all of it on the Super Admin `/document` page, then fix what was found.
**Who uses it:** the owner and the team (the page), every ROW user (the fixes).
**Done when (checkable):**
1. `python -I qa/reconcile.py` exits 0 (nothing in the inventory without a test row).
2. `/document` on test.rosteronwheels.com shows inventory, API reference, flows, catalog, matrix, results, bugs, security, scaling, coverage, from the latest data.
3. Every Critical and High bug in `qa/bugs.md` is fixed, has a test, and its original test case passes again on the test site.
4. Medium and Low bugs are fixed or listed with the owner's decision.
5. `dotnet test row/api.Tests`, admin `tsc`, lint and vitest are green; nothing committed until the owner says so.

**In scope:** web admin, API, workers, public sites, as on test.rosteronwheels.com. **Out of scope:** Flutter app screens, district website themes, Events + QR (other owners).
**Constraints:** test site runs on the production database; destructive actions only on `QA_TEST_` records; the four given logins are not changed; no email or push to real members; secrets stay out of git; deploy to test only, from `deploy/`.
**Risk:** HIGH (live data, security fixes on auth and tenant checks). **Run mode:** FULL (owner asked for agents in the brief).

## Ground truth

Stack: Next.js admin, ASP.NET Core + Dapper + MySQL, workers, IIS single server. 595 routes, 1,842 endpoints, 218 controllers, 211 modules, 41 jobs, 8 webhooks, 6 roles. Baseline before any fix: record `dotnet test row/api.Tests` and admin `tsc` output in step F0.

## Phase A: find (running)

| # | Item | State | Verify by |
|---|---|---|---|
| A1 | Inventory, API reference, flows, catalog | done | reconcile categories 11 to 13 show 0 missing |
| A2 | Crawl every page x role, desktop + 390px | Super Admin, District Admin, Thane City View, signed out done; web@ and AG running | `qa/evidence/crawl/<role>.json`, rows `CRAWL-*` |
| A3 | Permission sweep, every endpoint x role, read and write | done | `qa/evidence/authz/sweep-*.jsonl`, rows `AUTHZ-*` |
| A4 | Browser functional pass (tabs, search, sort, paging, export, empty submit, refresh) | running | rows `UI-*` |
| A5 | Hand-written create / edit / delete cases per module (Thane City View + ROW Test Club) | announcements, events done; next: documents, newsletters, contacts, speakers, members, projects, dues, district pages, Super Admin masters | rows `CRUD-*` |
| A6 | Security: remaining live checks (reset link, lockout on QA accounts, CSV formula, payments tampering with Stripe test cards) | open | rows `SEC-*`, `qa/security-report.md` |
| A7 | Load test 10 to 1000 users, after browser runs stop | open | `qa/load-test-results.md` |
| A8 | Coverage gate | open | `qa/reconcile.py` exit 0 |

Rule learnt in A3: the write sweep must not call "my own account" endpoints with the given logins. It filed erase requests and reset settings for tester@ and web@ (undone from the backup). Self endpoints are now tested only with `QA_TEST_` accounts.

## Phase B: document

| # | Item | Verify by |
|---|---|---|
| B1 | `qa/bugs.md` and `qa/security-report.md` written from results.csv (one entry per distinct bug, not per row) | every FAIL row maps to a bug id |
| B2 | Rebuild page data (`qa/tools/build_doc_data.py`), review `/document` at 1440 and 390 | screenshots in `qa/evidence/document/` |
| B3 | Deploy API + admin + `App_Data/qa-docs` to test only | `/admin/document` opens as Super Admin, 403 for others |

## Phase C: fix (starts when A and B are done; order = risk first)

Each fix: failing test first, smallest change in the shared code, rerun the original QA case on test, one item at a time. Schema changes ship as reversible SQL in `row/api/sql/`.

### C1 Critical (tenant and data exposure)

| Bug | Fix | Test |
|---|---|---|
| SEC-IDOR-004 any admin can change or delete any club's dues (`MembershipDuesController`, web and mobile paths) | load the dues row's club, check it with the existing guard (`_guard.ClubAsync` style) in every action that takes a dues, member-fee or payment id; 404 when the id does not exist | xUnit: other-club admin gets 403 on each action; QA case rerun |
| SEC-IDOR-001/002 `GET /api/Members` returns every member platform-wide with contacts | scope the list to the caller's clubs / district (Super Admin unchanged); cap pageSize at 100 | xUnit per role; QA case rerun |
| SEC-API-002 and 50 uncapped lists | one shared page-size clamp (max 100) used by every paged action | unit test on the clamp; spot check `/api/Clubs` |

### C2 High

| Bug | Fix |
|---|---|
| SEC-FILE-001 `.xht` / XML / SVGZ uploads served as active content | allow list of extensions per upload type in the one shared upload helper; serve `Documents` with `Content-Disposition: attachment` and `X-Content-Type-Options` for non-image types |
| SEC-XSS-001 script in event / project description reaches public sites | sanitise on save (existing server sanitiser) and render as text or sanitised HTML in club and district websites |
| SEC-AUTHN-002 app token 90 days, cannot be revoked | add `iat` + a per-member `tokens_valid_after` check; password change, role removal and logout set it |

### C3 Medium

Logout no-op (same mechanism as above), district documents readable signed out, announcement expiry before publish, self-edit of Rotary ID / donor level, empty-body settings reset, CSP inline scripts (nonces), job run history table + Super Admin screen, pages wider than a phone screen (51 Super Admin pages), failed API calls on page load found by the crawl.

### C4 Low

Stale required messages, district number format, duplicate-check message naming the holder, anonymous translate, version headers, Permissions-Policy, subscription state readable across tenants, broken character in the subdomain message, erase request without confirmation, dead routes (`/astryx-preview`), old gateway pages and webhooks still routed.

### C5 Scale (from `qa/scale-review.md`, after the load test confirms the order)

Proposed indexes, the dashboards that fire 21 to 32 API calls per page, connection pool and worker settings. Details in `qa/scaling-plan.md`.

## Phase D: verify and hand over

Review gates on the whole fix diff (code review, security review, error-honesty pass), full QA rerun of every FAIL case, coverage gate, update `row/HANDOFF.md`, `row/STATUS.md`, `row/ROW-CHANGES.md`. Commit and deploy only on the owner's word. Cleanup of `QA_TEST_` records with `qa/cleanup.py` after the owner has seen the page.

## Needs the owner

- Real AG login (`web+ag@`) is rejected as "Invalid credentials"; testing uses the QA AG account.
- Three probe files to delete on the server: `api/wwwroot/Documents/documentsafe/Group484/QA_TEST_*`.
- Restart of the local API on 5050 to see `/document` locally.
- Go-ahead before any fix is deployed and before anything is committed.

## Progress log (10 Dec, evening)

- Done: crawls for all logins (AG finishing), functional pass (club_tcv, club_admin done; super_admin, district_admin finishing), create/edit/delete on announcements, events, newsletters, documents at Thane City View, ROW Test Club and district 5656 (all test records deleted, checked in DB).
- New tools: `qa/tools/build_bugs.py` (grouped bugs -> `qa/bugs.md`, `qa/bugs.json`), `build_security.py` (-> `qa/security-report.md`), `build_lld.py` (-> `qa/design/lld-modules.json`), `build_hidden.py` (-> `qa/hidden-modules.md`), `build_stress.py` (-> `qa/load/modules.json`), `qa/load/stress.py <vus>` (per-module read stress, resumes, results `qa/evidence/load/stress-<vus>.jsonl`), `qa/load/write_stress.py <vus>` (creates + deletes, results `write-<vus>.jsonl`), `qa/tools/fields_pass.py <run>` (not yet run).
- Design docs written: `qa/design/hld.md`, `lld-common.md`; `/document` page shows System design, per-module design and grouped bugs (local only).
- Owner asked (10 Dec): stress 500 then 1000 users per module, write stress in Thane City View, district 5656 and ROW Test Club (owner approved), test hidden modules too, multi-agent allowed.
- Queued (task waits for browser passes): stress 500 reads, then writes 500. Still to start by hand: 1000 level, field pass, deeper create/edit/delete on switched-off modules, hidden-modules and stress views on `/document`, coverage gate.
- Fixes started early in parallel on local code only (no deploy, no commit): agent 1 = C1 + clamp + expiry-before-publish in row/api; agent 2 = NaN ids, events/manage calls, 390px overflow in row/admin.
- Rule learnt: district lists use `[role=menu]` row menus and a placeholder search box; club lists use a dialog and `input[type=search]`.
- 10 Dec late: fixes done locally, uncommitted, not deployed: row/api (dues owner check `WriteDeniedAsync` / `MembershipDuesOwnerAsync`, scoped `GET /api/Members` via `ViewerClubsAsync`, global `PageClampFilter` max 100 with tenant-path and attribute ceilings, subdomain message text), tests `row/api.Tests/TenantAndPagingSecurityTests.cs` (suite 1285 pass); row/admin (id guards on 8 pages, `events/[eventId]/layout.tsx` reserved names, `HeroTabs.tsx` scroll, two grid fixes, committee host).
- Local test bed: MySQL on 3317, data dir `_local/rowdb/data`, database `row_prod_copy` restored from `_local/backups/row_production-pre-qa-20261210-1540.sql.gz` (pre-QA: QA_ accounts are not in it). Fixed API runs on 127.0.0.1:5066 with `BackgroundJobs__Enabled=false`. `python qa/tools/verify_fixes_local.py` replays the attack cases there: dues cross-club 403, unknown id 404, member list scoped (club admin 30, district admin 31, Super Admin 2089, page cap 100), clubs cap 100, district dropdown 483.
- Retracted findings (script faults, rows corrected): expiry-before-publish (API answers 400), SEC-IDOR-005 (same-district directory is by design), "empty form saved" on edit pages (re-save of loaded values; 9 projects + 1 event only got a new modified stamp), NaN ids and events/manage calls (crawler used a word as id; downgraded to Low, guarded anyway).
- Open for owner: member search across clubs when adding a member; Districts / Zones ceiling 1000; AG / member reach to club-admin screens; delete `astryx-preview` dev page.
